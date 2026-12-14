/**
 * A Project backed by a Tibia 11+ `.assets` folder (appearances.dat +
 * catalog-content.json + sprite sheets).
 */
import {
  Project,
  createFrameGroup,
  featuresFor,
  getVersion,
  versionLabel,
  type DatFile,
  type FrameGroup,
  type ThingCategory,
  type ThingType,
} from '../core/index.ts'
import { SPRITE_SIZE, SpriteArchive } from '../core/spr/spr.ts'
import {
  buildAppearances,
  readAppearances,
  writeAppearances,
  appearanceToThing,
  type AppearancesFile,
  type AppearanceExtras,
  type ThingTypeWithAppearance,
} from './appearances.ts'
import type { Catalog, CatalogEntry, SheetEntry } from './sheets.ts'
import { SHEET_SIZE, sheetCapacity, buildSheetPixels, encodeSheet } from './sheets.ts'
import { SheetSpriteArchive, layoutForPixels } from './sheetArchive.ts'

export interface AssetsSource {
  dir: string
  assetsDir: string
  catalogPath: string
  appearancesPath: string
  catalog: Catalog
  appearances: Uint8Array
  loadSheet: (file: string) => Promise<Uint8Array>
  version?: number
  onSheetLoaded?: (loaded: number) => void
}

export interface AssetsSave {
  appearances: Uint8Array
  sheets: Array<{ file: string; data: Uint8Array }>
  catalog: string
  newEntries: CatalogEntry[]
}

export const FIRST_SPRITE_ID = 1

function thingList(
  appearances: AppearancesFile['objects'],
  category: ThingCategory,
  firstId: number,
  resolve: Parameters<typeof appearanceToThing>[2],
): ThingType[] {
  if (!appearances.length) return []
  const map = new Map(appearances.map((appearance) => [appearance.id, appearance]))
  const max = Math.max(...appearances.map((appearance) => appearance.id))
  const out: ThingType[] = []
  for (let id = firstId; id <= max; id++) {
    const appearance = map.get(id)
    out.push(
      appearance
        ? (appearanceToThing(appearance, category, resolve) as ThingType)
        : { id, category, flags: {}, groups: [createFrameGroup()] },
    )
  }
  return out
}

export class AssetsProject extends Project {
  source: AssetsSource
  archive: SheetSpriteArchive
  appearances: AppearancesFile

  constructor(source: AssetsSource) {
    const version = source.version ?? 1287
    const appearances = readAppearances(source.appearances)
    const maxAppearanceSprite = Math.max(
      1,
      ...[...appearances.objects, ...appearances.outfits, ...appearances.effects, ...appearances.missiles]
        .flatMap((appearance) => appearance.frameGroups)
        .flatMap((group) => group.spriteInfo.spriteIds),
    )
    const archive = new SheetSpriteArchive({
      count: 0,
      sheets: source.catalog.sheets,
      load: source.loadSheet,
      onLoaded: source.onSheetLoaded,
      nextId: maxAppearanceSprite + 1,
    })
    const resolve = {
      tileSize: (spriteId: number) => archive.tileSize(spriteId),
      pieces: (spriteId: number, width: number, height: number) => archive.registerSprite(spriteId, width, height),
    }
    const dat: DatFile = {
      signature: 0,
      items: thingList(appearances.objects, 'item', 100, resolve),
      outfits: thingList(appearances.outfits, 'outfit', 1, resolve),
      effects: thingList(appearances.effects, 'effect', 1, resolve),
      missiles: thingList(appearances.missiles, 'missile', 1, resolve),
    }
    const features = { ...featuresFor(version), transparency: true }
    super(version, features, dat, archive as unknown as SpriteArchive)
    archive.setNextId(Math.max(maxAppearanceSprite, archive.count) + 1)
    this.source = source
    this.archive = archive
    this.appearances = appearances
    // Small/medium clients fit comfortably in memory; load them in the background so
    // the analysis tools always see the whole client.
    if (source.catalog.sheets.length <= 240) void archive.ensureAll()
  }

  get label(): string {
    return `${versionLabel(this.version)} · assets`
  }

  get isAssets(): boolean {
    return true
  }

  async ensureAllSprites(progress?: (done: number, total: number) => void): Promise<void> {
    await this.archive.ensureAll(progress)
  }

  /** Load the sheets needed to recompose the groups that changed. */
  async prepareSave(): Promise<void> {
    const ids: number[] = []
    for (const category of ['item', 'outfit', 'effect', 'missile'] as const) {
      for (const thing of this.list(category)) {
        const extras = (thing as ThingTypeWithAppearance).appearance
        thing.groups.forEach((group, index) => {
          const original = extras?.groups?.[index]
          if (!original) {
            ids.push(...group.sprites)
            return
          }
          if (
            original.patternX !== group.patternX ||
            original.patternY !== group.patternY ||
            original.patternZ !== group.patternZ ||
            original.layers !== group.layers ||
            original.frames !== group.frames ||
            original.width !== group.width ||
            original.height !== group.height ||
            this.archive.anyDirty(group.sprites)
          ) {
            ids.push(...group.sprites)
          }
        })
      }
    }
    await this.archive.ensureIds(ids.filter(Boolean))
  }

  /** Build the files to write: appearances.dat, new sheets and the catalog. */
  compileAssets(): AssetsSave {
    const pool = new ComposedPool()
    const owners = new Map<FrameGroup, { thing: ThingType; index: number }>()
    for (const category of ['item', 'outfit', 'effect', 'missile'] as const) {
      for (const thing of this.list(category)) {
        thing.groups.forEach((group, index) => owners.set(group, { thing, index }))
      }
    }
    const compose = (group: FrameGroup, slot: number, width: number, height: number): number => {
      const image = composeSlot(this.archive, group, slot, width, height)
      return pool.add(width * SPRITE_SIZE, height * SPRITE_SIZE, image)
    }
    const isDirty = (group: FrameGroup, index: number): boolean => {
      const owner = owners.get(group)
      const original = (owner?.thing as ThingTypeWithAppearance | undefined)?.appearance?.groups?.[index]
      if (!original) return true
      if (
        original.patternX !== group.patternX ||
        original.patternY !== group.patternY ||
        original.patternZ !== group.patternZ ||
        original.layers !== group.layers ||
        original.frames !== group.frames ||
        original.width !== group.width ||
        original.height !== group.height
      ) {
        return true
      }
      return this.archive.anyDirty(group.sprites)
    }
    const appearances = buildAppearances(this.dat, this.appearances, { compose, isDirty })
    const assign = pool.assign(this.archive.nextComposedId)
    replaceTemporaryIds(appearances, assign)
    const packed = pool.pack()
    const newEntries: CatalogEntry[] = packed.map((sheet) => ({
      type: 'sprite',
      file: sheet.file,
      spritetype: sheet.layout,
      firstspriteid: sheet.firstId,
      lastspriteid: sheet.lastId,
      area: 0,
    }))
    this.pendingComposed = packed.map(({ file, layout, firstId, lastId }) => ({ file, layout, firstId, lastId }))
    const catalogEntries = [...this.source.catalog.raw, ...newEntries]
    return {
      appearances: writeAppearances(appearances),
      sheets: packed.map((sheet) => ({ file: sheet.file, data: sheet.data })),
      catalog: JSON.stringify(catalogEntries, null, 2),
      newEntries,
    }
  }

  private pendingComposed: SheetEntry[] = []

  markSaved(saved?: Uint8Array): void {
    this.archive.markSaved()
    this.source.catalog.raw.push(
      ...this.pendingComposed.map((sheet) => ({
        type: 'sprite',
        file: sheet.file,
        spritetype: sheet.layout,
        firstspriteid: sheet.firstId,
        lastspriteid: sheet.lastId,
        area: 0,
      })),
    )
    this.source.catalog.sheets.push(...this.pendingComposed)
    this.source.catalog.sheets.sort((a, b) => a.firstId - b.firstId)
    this.pendingComposed = []
    const file = saved ? readAppearances(saved) : this.appearances
    this.appearances = file
    const keys: Array<[ThingCategory, keyof AppearancesFile]> = [
      ['item', 'objects'],
      ['outfit', 'outfits'],
      ['effect', 'effects'],
      ['missile', 'missiles'],
    ]
    for (const [category, key] of keys) {
      const byId = new Map(file[key].map((appearance) => [appearance.id, appearance]))
      for (const thing of this.list(category)) {
        const appearance = byId.get(thing.id)
        const extras = (thing as ThingTypeWithAppearance).appearance
        if (!appearance || !extras?.groups) continue
        appearance.frameGroups.forEach((frameGroup, index) => {
          const group = thing.groups[index]
          extras.groups![index] = {
            spriteIds: frameGroup.spriteInfo.spriteIds.slice(),
            width: group?.width ?? 1,
            height: group?.height ?? 1,
            patternX: group?.patternX ?? 1,
            patternY: group?.patternY ?? 1,
            patternZ: group?.patternZ ?? 1,
            layers: group?.layers ?? 1,
            frames: group?.frames ?? 1,
          }
        })
      }
    }
  }
}

export function isAssetsProject(project: Project | null | undefined): project is AssetsProject {
  return !!project && project instanceof AssetsProject
}

/** Open an assets folder from raw file contents. */
export function openAssetsProject(source: AssetsSource): AssetsProject {
  return new AssetsProject(source)
}

function composeSlot(
  archive: SheetSpriteArchive,
  group: FrameGroup,
  slot: number,
  width: number,
  height: number,
): Uint8Array {
  const out = new Uint8Array(width * SPRITE_SIZE * height * SPRITE_SIZE * 4)
  const base = slot * width * height
  for (let h = 0; h < height; h++) {
    for (let w = 0; w < width; w++) {
      const id = group.sprites[base + h * width + w] ?? 0
      if (!id) continue
      const pixels = archive.getPixels(id)
      const ox = (width - 1 - w) * SPRITE_SIZE
      const oy = (height - 1 - h) * SPRITE_SIZE
      for (let y = 0; y < SPRITE_SIZE; y++) {
        for (let x = 0; x < SPRITE_SIZE; x++) {
          const s = (y * SPRITE_SIZE + x) * 4
          const d = ((oy + y) * width * SPRITE_SIZE + ox + x) * 4
          const alpha = pixels[s + 3]
          if (!alpha) continue
          if (alpha === 255 || out[d + 3] === 0) {
            out[d] = pixels[s]
            out[d + 1] = pixels[s + 1]
            out[d + 2] = pixels[s + 2]
            out[d + 3] = alpha
          } else {
            const sa = alpha / 255
            const da = out[d + 3] / 255
            const oa = sa + da * (1 - sa)
            out[d] = Math.round((pixels[s] * sa + out[d] * da * (1 - sa)) / oa)
            out[d + 1] = Math.round((pixels[s + 1] * sa + out[d + 1] * da * (1 - sa)) / oa)
            out[d + 2] = Math.round((pixels[s + 2] * sa + out[d + 2] * da * (1 - sa)) / oa)
            out[d + 3] = Math.round(oa * 255)
          }
        }
      }
    }
  }
  return out
}

function hashImage(width: number, height: number, data: Uint8Array): string {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < data.length; i++) {
    h1 = Math.imul(h1 ^ data[i], 0x01000193)
    h2 = Math.imul(h2 ^ data[i], 0x5bd1e995)
  }
  return `${width}x${height}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}:${data.length}`
}

/** Collects composed sprites, deduplicates them and packs them into sheets. */
class ComposedPool {
  private images = new Map<string, { width: number; height: number; data: Uint8Array }>()
  private temporary = new Map<number, string>()
  private nextTemporary = -1
  private ids = new Map<string, number>()

  add(width: number, height: number, data: Uint8Array): number {
    const key = hashImage(width, height, data)
    if (!this.images.has(key)) this.images.set(key, { width, height, data })
    const temp = this.nextTemporary--
    this.temporary.set(temp, key)
    return temp
  }

  /** Assign final ids grouped by layout so every sheet covers a contiguous range. */
  assign(startId: number): Map<number, number> {
    const byLayout = new Map<number, string[]>()
    for (const [key, image] of this.images) {
      const layout = layoutForPixels(image.width, image.height)
      const list = byLayout.get(layout)
      if (list) list.push(key)
      else byLayout.set(layout, [key])
    }
    let id = startId
    const result = new Map<number, number>()
    for (const [, keys] of byLayout) {
      for (const key of keys) this.ids.set(key, id++)
    }
    for (const [temp, key] of this.temporary) result.set(temp, this.ids.get(key)!)
    return result
  }

  /** Build sheets for the assigned ids (contiguous per layout). */
  pack(): Array<{ file: string; layout: number; firstId: number; lastId: number; data: Uint8Array }> {
    const byLayout = new Map<number, Array<{ id: number; data: Uint8Array }>>()
    for (const [key, id] of this.ids) {
      const image = this.images.get(key)!
      const layout = layoutForPixels(image.width, image.height)
      const list = byLayout.get(layout)
      if (list) list.push({ id, data: image.data })
      else byLayout.set(layout, [{ id, data: image.data }])
    }
    const out: Array<{ file: string; layout: number; firstId: number; lastId: number; data: Uint8Array }> = []
    for (const [layout, sprites] of byLayout) {
      sprites.sort((a, b) => a.id - b.id)
      const capacity = sheetCapacity(layout)
      for (let i = 0; i < sprites.length; i += capacity) {
        const chunk = sprites.slice(i, i + capacity)
        const firstId = chunk[0].id
        const lastId = chunk[chunk.length - 1].id
        const pixels = buildSheetPixels(layout, chunk.length, (index) => chunk[index].data)
        out.push({ file: `sprites-${firstId}-${lastId}.bmp.lzma`, layout, firstId, lastId, data: encodeSheet(pixels) })
      }
    }
    return out
  }
}

function replaceTemporaryIds(file: AppearancesFile, map: Map<number, number>): void {
  for (const appearance of [...file.objects, ...file.outfits, ...file.effects, ...file.missiles]) {
    for (const group of appearance.frameGroups) {
      group.spriteInfo.spriteIds = group.spriteInfo.spriteIds.map((id) => (id < 0 ? (map.get(id) ?? 0) : id))
    }
  }
}

export interface BuiltAssets {
  appearances: Uint8Array
  catalog: string
  sheets: Array<{ file: string; data: Uint8Array }>
  spriteCount: number
}

/**
 * Convert a DAT/SPR project into a Tibia 11+ assets folder: appearances.dat,
 * catalog-content.json and one `.bmp.lzma` sheet per sprite-sheet layout.
 */
export async function buildAssetsFromProject(
  project: Project,
  options: {
    version?: number
    onProgress?: (done: number, total: number) => void
    shouldCancel?: () => boolean
  } = {},
): Promise<BuiltAssets> {
  const version = options.version ?? 1287
  const pool = new ComposedPool()
  const appearances = buildAppearances(project.dat as never, undefined, {
    compose: (group, slot, width, height) => {
      const image = composeSlotFromProject(project, group, slot)
      return pool.add(width * SPRITE_SIZE, height * SPRITE_SIZE, image)
    },
    isDirty: () => true,
  })
  const assign = pool.assign(FIRST_SPRITE_ID)
  replaceTemporaryIds(appearances, assign)
  const packed = pool.pack()
  const sheets = packed.map((sheet) => ({ file: sheet.file, data: sheet.data }))
  const entries: CatalogEntry[] = packed.map((sheet) => ({
    type: 'sprite',
    file: sheet.file,
    spritetype: sheet.layout,
    firstspriteid: sheet.firstId,
    lastspriteid: sheet.lastId,
    area: 0,
  }))
  options.onProgress?.(1, 1)
  return {
    appearances: writeAppearances(appearances),
    catalog: JSON.stringify([{ type: 'appearances', file: 'appearances.dat' }, ...entries], null, 2),
    sheets,
    spriteCount: project.spr.count,
  }
}

function composeSlotFromProject(project: Project, group: FrameGroup, slot: number): Uint8Array {
  const width = group.width
  const height = group.height
  const out = new Uint8Array(width * SPRITE_SIZE * height * SPRITE_SIZE * 4)
  const base = slot * width * height
  for (let h = 0; h < height; h++) {
    for (let w = 0; w < width; w++) {
      const id = group.sprites[base + h * width + w] ?? 0
      if (!id) continue
      const pixels = project.spr.getPixels(id)
      const ox = (width - 1 - w) * SPRITE_SIZE
      const oy = (height - 1 - h) * SPRITE_SIZE
      for (let y = 0; y < SPRITE_SIZE; y++) {
        for (let x = 0; x < SPRITE_SIZE; x++) {
          const s = (y * SPRITE_SIZE + x) * 4
          const d = ((oy + y) * width * SPRITE_SIZE + ox + x) * 4
          out[d] = pixels[s]
          out[d + 1] = pixels[s + 1]
          out[d + 2] = pixels[s + 2]
          out[d + 3] = pixels[s + 3]
        }
      }
    }
  }
  return out
}

export type { AppearanceExtras, AppearancesFile, SheetEntry }
export { SHEET_SIZE }
