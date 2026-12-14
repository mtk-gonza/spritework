/**
 * A SpriteArchive-compatible view over Tibia 11+ sprite sheets.
 *
 * Sprites are split into 32x32 pieces so the DAT-based editor can render large
 * (multi-tile) items exactly as the client does. Sheets are decoded lazily: reading
 * a piece queues its sheet and returns transparent pixels until it has loaded.
 *
 * Saving only writes *new* sheets for sprites created or edited in the session;
 * untouched sheets and appearance ids are reused as-is.
 */
import { SPRITE_RGBA_BYTES, SPRITE_SIZE, isEmptySprite } from '../core/spr/spr.ts'
import {
  SHEET_LAYOUTS,
  type SheetEntry,
  decodeSheet,
  readSubTile,
  buildSheetPixels,
  encodeSheet,
  sheetCapacity,
  sheetColumns,
  sheetTileSize,
} from './sheets.ts'

export interface SheetArchiveOptions {
  count: number
  sheets: SheetEntry[]
  load: (file: string) => Promise<Uint8Array>
  onLoaded?: (count: number) => void
  /** First id used for sprites written to new sheets. */
  nextId?: number
}

interface SheetState {
  pixels?: Uint8Array
  loading?: boolean
  error?: string
}

interface PieceRef {
  file: string
  index: number
  subW: number
  subH: number
}

export interface ComposedSprite {
  id: number
  layout: number
  width: number
  height: number
  data: Uint8Array
}

interface PendingSheet {
  file: string
  layout: number
  firstId: number
  sprites: ComposedSprite[]
}

/** Find the sprite sheet layout whose tile size is `width`x`height` pixels. */
export function layoutForPixels(width: number, height: number): number {
  const index = SHEET_LAYOUTS.findIndex((entry) => entry.width === width && entry.height === height)
  if (index >= 0) return index
  const fallback = SHEET_LAYOUTS.findIndex((entry) => entry.width >= width && entry.height >= height)
  return fallback >= 0 ? fallback : 0
}

export class SheetSpriteArchive {
  signature = 0
  options = { extended: true, transparency: true }
  sheets: SheetEntry[]
  private states = new Map<string, SheetState>()
  private pieces: Array<PieceRef | null> = []
  private pieceCache = new Map<string, number[]>()
  private piecesBySheet = new Map<string, number[]>()
  private sprites = new Map<number, Uint8Array>()
  private overrides = new Map<number, Uint8Array>()
  private cleared = new Set<number>()
  private dirtyPieces = new Set<number>()
  private _count: number
  private nextId: number
  private pending: PendingSheet[] = []
  private load: (file: string) => Promise<Uint8Array>
  private onLoaded?: (count: number) => void
  private notifyTimer: ReturnType<typeof setTimeout> | null = null
  private queue: string[] = []
  private active = 0
  private maxParallel = 4

  constructor(options: SheetArchiveOptions) {
    this._count = options.count
    this.sheets = options.sheets.slice()
    this.load = options.load
    this.onLoaded = options.onLoaded
    this.nextId = options.nextId ?? options.count + 1
  }

  get count(): number {
    return this._count
  }

  get nextComposedId(): number {
    return this.nextId
  }

  setNextId(id: number): void {
    if (id > this.nextId) this.nextId = id
  }

  get allSheets(): SheetEntry[] {
    return [...this.sheets, ...this.pending.filter((sheet) => sheet.sprites.length).map((sheet) => ({
      file: sheet.file,
      layout: sheet.layout,
      firstId: sheet.firstId,
      lastId: sheet.firstId + sheetCapacity(sheet.layout) - 1,
    }))]
  }

  get loadedSheetCount(): number {
    return [...this.states.values()].filter((state) => state.pixels).length
  }

  get sheetCount(): number {
    return this.allSheets.length
  }

  get fullyLoaded(): boolean {
    return this.sheets.every((sheet) => this.states.get(sheet.file)?.pixels)
  }

  /** Tile size in 32px units for a sprite (from the sheet layout). */
  tileSize(spriteId: number): { width: number; height: number } {
    const sheet = this.sheetFor(spriteId)
    if (!sheet) return { width: 1, height: 1 }
    const tile = sheetTileSize(sheet.layout)
    return { width: Math.max(1, Math.round(tile.width / 32)), height: Math.max(1, Math.round(tile.height / 32)) }
  }

  /** Register the 32x32 pieces of a composed appearance sprite and return their ids. */
  registerSprite(spriteId: number, width: number, height: number): number[] {
    const key = `${spriteId}:${width}x${height}`
    const cached = this.pieceCache.get(key)
    if (cached) return cached
    const sheet = this.sheetFor(spriteId)
    if (!sheet) return new Array(width * height).fill(0)
    const index = spriteId - sheet.firstId
    if (index < 0 || index >= sheetCapacity(sheet.layout)) return new Array(width * height).fill(0)
    const ids: number[] = []
    for (let subH = 0; subH < height; subH++) {
      for (let subW = 0; subW < width; subW++) {
        const id = ++this._count
        this.pieces[id - 1] = { file: sheet.file, index, subW, subH }
        ids.push(id)
        const list = this.piecesBySheet.get(sheet.file)
        if (list) list.push(id)
        else this.piecesBySheet.set(sheet.file, [id])
      }
    }
    this.pieceCache.set(key, ids)
    const state = this.states.get(sheet.file)
    if (state?.pixels) this.paintSheet(sheet)
    return ids
  }

  private sheetFor(id: number): SheetEntry | undefined {
    if (id <= 0) return undefined
    const all = this.allSheets
    let lo = 0
    let hi = all.length - 1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      const sheet = all[mid]
      if (id < sheet.firstId) hi = mid - 1
      else if (id > sheet.lastId) lo = mid + 1
      else return sheet
    }
    return undefined
  }

  private paintSheet(sheet: SheetEntry): void {
    const state = this.states.get(sheet.file)
    if (!state?.pixels) return
    for (const id of this.piecesBySheet.get(sheet.file) ?? []) {
      if (this.dirtyPieces.has(id) || this.cleared.has(id)) continue
      const ref = this.pieces[id - 1]
      if (!ref) continue
      this.sprites.set(id, readSubTile(state.pixels, sheet.layout, ref.index, ref.subW, ref.subH))
    }
  }

  private schedule(sheet: SheetEntry): void {
    const state = this.states.get(sheet.file) ?? {}
    this.states.set(sheet.file, state)
    if (state.pixels || state.loading) return
    state.loading = true
    this.queue.push(sheet.file)
    this.pump()
  }

  private pump(): void {
    while (this.active < this.maxParallel && this.queue.length) {
      const file = this.queue.shift()!
      const sheet = this.allSheets.find((entry) => entry.file === file)
      if (!sheet) continue
      this.active++
      void this.load(file)
        .then((bytes) => {
          const state = this.states.get(file) ?? {}
          state.pixels = decodeSheet(bytes)
          state.loading = false
          this.states.set(file, state)
          this.paintSheet(sheet)
          this.scheduleNotify()
        })
        .catch((error: Error) => {
          const state = this.states.get(file) ?? {}
          state.loading = false
          state.error = error.message
          this.states.set(file, state)
        })
        .finally(() => {
          this.active--
          this.pump()
        })
    }
  }

  private scheduleNotify(): void {
    if (!this.onLoaded) return
    if (this.notifyTimer) return
    this.notifyTimer = setTimeout(() => {
      this.notifyTimer = null
      this.onLoaded?.(this.loadedSheetCount)
    }, 60)
  }

  /** Load every sheet (used by tools that scan the whole client). */
  async ensureAll(progress?: (done: number, total: number) => void): Promise<void> {
    const sheets = this.sheets
    let done = 0
    for (const sheet of sheets) {
      const state = this.states.get(sheet.file)
      if (!state?.pixels) {
        try {
          state && (state.loading = true)
          const bytes = await this.load(sheet.file)
          const current = this.states.get(sheet.file) ?? {}
          current.pixels = decodeSheet(bytes)
          current.loading = false
          this.states.set(sheet.file, current)
          this.paintSheet(sheet)
        } catch (error) {
          this.states.set(sheet.file, { error: (error as Error).message })
        }
      }
      done++
      progress?.(done, sheets.length)
      if (done % 4 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
    }
    this.onLoaded?.(this.loadedSheetCount)
  }

  /** Load only the sheets that hold the given sprite ids (used before saving). */
  async ensureIds(ids: number[]): Promise<void> {
    const files = new Set<string>()
    for (const id of ids) {
      const sheet = this.sheetFor(id)
      if (sheet && !this.states.get(sheet.file)?.pixels) files.add(sheet.file)
    }
    const pending = [...files].map(async (file) => {
      const sheet = this.allSheets.find((entry) => entry.file === file)
      if (!sheet) return
      const bytes = await this.load(file)
      this.states.set(file, { pixels: decodeSheet(bytes) })
      this.paintSheet(sheet)
    })
    await Promise.all(pending)
    this.onLoaded?.(this.loadedSheetCount)
  }

  has(id: number): boolean {
    return id >= 1 && id <= this._count
  }

  isPieceDirty(id: number): boolean {
    return this.dirtyPieces.has(id)
  }

  anyDirty(ids: number[]): boolean {
    return ids.some((id) => this.dirtyPieces.has(id))
  }

  isEmpty(id: number): boolean {
    const sprite = this.sprites.get(id)
    if (sprite) return isEmptySprite(sprite)
    if (this.cleared.has(id)) return true
    const ref = this.pieces[id - 1]
    if (ref) {
      const sheet = this.sheetFor(id)
      if (sheet) this.schedule(sheet)
    }
    return false
  }

  getPixels(id: number, out?: Uint8Array): Uint8Array {
    const sprite = this.sprites.get(id)
    if (sprite) {
      if (!out) return sprite
      out.set(sprite)
      return out
    }
    if (!this.cleared.has(id)) {
      const sheet = this.sheetFor(id)
      if (sheet) this.schedule(sheet)
    }
    if (out) {
      out.fill(0)
      return out
    }
    return new Uint8Array(SPRITE_RGBA_BYTES)
  }

  setPixels(id: number, rgba: Uint8Array): void {
    if (id < 1) throw new Error('Sprite ids start at 1')
    if (rgba.length !== SPRITE_RGBA_BYTES) throw new Error(`Sprite must be ${SPRITE_SIZE}x${SPRITE_SIZE} RGBA`)
    if (id > this._count) {
      this._count = id
      while (this.pieces.length < id) this.pieces.push(null)
    }
    this.sprites.set(id, rgba.slice())
    this.overrides.set(id, rgba.slice())
    this.cleared.delete(id)
    this.dirtyPieces.add(id)
  }

  /** Add a new 32x32 sprite as a DAT piece. */
  add(rgba: Uint8Array): number {
    const id = this._count + 1
    this.setPixels(id, rgba)
    return id
  }

  /**
   * Reserve an appearance sprite id and queue its composed image for a new sheet.
   * The image must already be the full tile (width x height pixels).
   */
  addComposed(width: number, height: number, data: Uint8Array): number {
    const layout = layoutForPixels(width, height)
    const tile = sheetTileSize(layout)
    if (tile.width !== width || tile.height !== height) {
      throw new Error(`No sprite sheet layout for ${width}x${height}px`)
    }
    const id = this.nextId++
    const last = this.pending[this.pending.length - 1]
    const capacity = sheetCapacity(layout)
    if (last && last.layout === layout && last.sprites.length < capacity && last.firstId + last.sprites.length === id) {
      last.sprites.push({ id, layout, width, height, data })
    } else {
      this.pending.push({
        file: `sprites-${id}-${id + capacity - 1}.bmp.lzma`,
        layout,
        firstId: id,
        sprites: [{ id, layout, width, height, data }],
      })
    }
    return id
  }

  clear(id: number): void {
    if (!this.has(id)) return
    this.sprites.delete(id)
    this.overrides.delete(id)
    this.cleared.add(id)
    this.dirtyPieces.add(id)
  }

  resize(count: number): void {
    for (const id of [...this.overrides.keys()]) if (id > count) this.overrides.delete(id)
    this._count = count
  }

  get modified(): boolean {
    return this.dirtyPieces.size > 0 || this.pending.length > 0
  }

  /** Encode the sheets created or edited in this session. */
  exportSheets(): { sheets: Array<{ file: string; data: Uint8Array }>; entries: SheetEntry[] } {
    const sheets: Array<{ file: string; data: Uint8Array }> = []
    const entries: SheetEntry[] = []
    for (const pending of this.pending) {
      const capacity = sheetCapacity(pending.layout)
      const pixels = buildSheetPixels(pending.layout, pending.sprites.length, (index) => {
        const sprite = pending.sprites[index]
        return sprite ? sprite.data : new Uint8Array(SPRITE_RGBA_BYTES)
      })
      const lastId = pending.firstId + Math.max(1, pending.sprites.length) - 1
      sheets.push({ file: pending.file, data: encodeSheet(pixels) })
      entries.push({
        file: pending.file,
        layout: pending.layout,
        firstId: pending.firstId,
        lastId: Math.min(pending.firstId + capacity - 1, lastId),
      })
    }
    return { sheets, entries }
  }

  markSaved(): void {
    this.dirtyPieces.clear()
    this.overrides.clear()
    this.cleared.clear()
    for (const pending of this.pending) {
      const capacity = sheetCapacity(pending.layout)
      this.sheets.push({
        file: pending.file,
        layout: pending.layout,
        firstId: pending.firstId,
        lastId: pending.firstId + Math.min(capacity, pending.sprites.length) - 1,
      })
    }
    this.pending = []
    this.sheets.sort((a, b) => a.firstId - b.firstId)
    this.nextId = Math.max(this.nextId, this._count + 1)
  }

  errorFor(file: string): string | undefined {
    return this.states.get(file)?.error
  }
}
