import { create } from 'zustand'
import {
  FIRST_ID,
  Project,
  SPRITE_SIZE,
  cropImage,
  diffDat,
  diffSprites,
  itemAttribute,
  parseItemsXml,
  renderSheet,
  serializeItemsXml,
  type DatDiff,
  type FrameImage,
  type ItemsXmlDocument,
  type SpriteDiff,
  type ThingCategory,
  type ThingFlags,
  type ThingType
} from '@shared/tibia/core/index.ts'
import type { ClientFiles, ClientMeta, Rail, Tab, Toast } from '../lib/types'
import { basename } from '../lib/utils'
import { canvasToPng, decodeImageFile, imageToCanvas } from '../lib/image'
import { versionLabel } from '@shared/tibia/core/index.ts'
import { applyLook, lookById } from '../lib/recolor'
import { duplicateSpriteGroups, findSimilarSprites, unusedSpriteIds, type SimilarSprite } from '../lib/analysis'
import { animationFrames, buildAnimationSheetsZip, buildClientZip, encodeApng, encodeGif } from '../lib/export'
import { zipSync, strToU8 } from 'fflate'
import { buildAssetsFromProject, isAssetsProject, openAssetsProject } from '@shared/tibia/assets/project.ts'
import { parseCatalog } from '@shared/tibia/assets/sheets.ts'
import { addServerItemsForAll, readOtb, writeOtb, type OtbFile } from '@shared/tibia/otb/otb.ts'

interface HistoryEntry {
  label: string
  undo: () => void
  redo: () => void
}

export interface CompareState {
  project: Project
  meta: ClientMeta
  datDiff: DatDiff
  spriteDiff: SpriteDiff
}

export type Theme = 'dark' | 'light'

export type ToolId =
  | 'recolor'
  | 'create'
  | 'checks'
  | 'cleanup'
  | 'compare'
  | 'export'
  | 'server'
  | 'find'
  | 'history'
  | 'sandbox'

export interface LookOptions {
  amount?: number
  keepOutline?: boolean
  frame?: number
  stretch?: boolean
  /** Extra variants create duplicates with the look shifted per frame. */
  copies?: number
  /** Recolor the original things too (default true). */
  includeOriginal?: boolean
}

export interface CreateImageOptions {
  flags?: ThingFlags
  frames?: number
  patternX?: number
  patternY?: number
  patternZ?: number
  layers?: number
  animationMs?: number
  tileSize?: number
}

interface AppState {
  meta: ClientMeta | null
  project: Project | null
  rail: Rail
  toolId: ToolId
  category: ThingCategory
  search: string
  selection: { category: ThingCategory; id: number } | null
  spriteEditorId: number | null
  tabs: Tab[]
  activeTab: string
  revision: number
  dirty: boolean
  loading: string | null
  history: HistoryEntry[]
  future: HistoryEntry[]
  toast: Toast | null
  paletteOpen: boolean
  aboutOpen: boolean
  saveAsOpen: boolean
  recent: Array<{ path: string; label: string; version?: number; openedAt: number }>
  /** Ids selected in the current category (Ctrl/Shift click in the grid). */
  multiIds: number[]
  /** `${category}:${id}` -> true. Persisted in localStorage. */
  favorites: Record<string, true>
  theme: Theme
  itemXml: ItemsXmlDocument | null
  itemXmlPath: string | null
  itemNames: Record<number, string>
  otb: OtbFile | null
  otbPath: string | null
  compare: CompareState | null

  setRail: (rail: Rail) => void
  setTool: (tool: ToolId) => void
  openTool: (tool: ToolId) => void
  ensureAssetsLoaded: () => Promise<void>
  setCategory: (category: ThingCategory) => void
  setSearch: (search: string) => void
  selectThing: (category: ThingCategory, id: number, openTab?: boolean) => void
  focusThing: (category: ThingCategory, id: number) => void
  openSpriteEditor: (id: number) => void
  closeSpriteEditor: () => void
  activateTab: (id: string) => void
  closeTab: (id: string) => void
  setActiveTab: (id: string) => void
  bump: () => void
  setToast: (toast: Toast | null) => void
  notify: (message: string, kind?: Toast['kind']) => void
  setPalette: (open: boolean) => void
  setAbout: (open: boolean) => void
  setSaveAsOpen: (open: boolean) => void
  setLoading: (message: string | null) => void

  openClientDialog: () => Promise<void>
  openClient: (dir: string) => Promise<void>
  openDropped: (paths: string[]) => Promise<void>
  loadRecent: () => Promise<void>
  closeClient: () => void

  mutateThing: (label: string, fn: (thing: ThingType) => void) => void
  setThing: (thing: ThingType, label: string) => void
  setSpritePixels: (id: number, rgba: Uint8Array, label: string) => void
  importSprites: (files: Array<{ name: string; data: Uint8Array }>) => Promise<number>
  replaceSpriteFromImage: (id: number, data: Uint8Array) => Promise<void>

  setMulti: (ids: number[]) => void
  toggleMulti: (id: number, additive: boolean) => void
  clearMulti: () => void
  toggleFavorite: (category: ThingCategory, id: number) => void
  setTheme: (theme: Theme) => void

  bulkMutate: (label: string, fn: (thing: ThingType, id: number) => void, ids?: number[]) => void
  applyLook: (lookId: string, options?: LookOptions, ids?: number[]) => void
  transformThings: (label: string, fn: (pixels: Uint8Array, spriteId: number) => Uint8Array, ids?: number[]) => void
  copyFrom: (source: { category: ThingCategory; id: number }, targets: number[], mode: 'flags' | 'look' | 'both') => void
  deleteThings: (category: ThingCategory, ids: number[]) => void
  duplicateThings: (category: ThingCategory, ids: number[]) => void
  createThingsFromImages: (category: ThingCategory, files: Array<{ name: string; data: Uint8Array }>, options?: CreateImageOptions) => Promise<number[]>
  createThingFromImage: (category: ThingCategory, image: { width: number; height: number; data: Uint8Array }, options?: CreateImageOptions) => number
  createThingFromParts: (
    category: ThingCategory,
    parts: Array<FrameImage>,
    options?: CreateImageOptions
  ) => number
  findSimilar: (image: { width: number; height: number; data: Uint8Array }) => SimilarSprite[]
  mergeDuplicateSprites: () => number
  removeUnusedSprites: () => number
  jumpHistory: (index: number) => void

  openCompareDialog: () => Promise<void>
  closeCompare: () => void
  importFromCompare: (category: ThingCategory, id: number) => void

  exportClientZip: (options?: { includeClient?: boolean; includeSprites?: boolean }) => Promise<void>
  convertToAssets: (version?: number) => Promise<void>
  exportAnimation: (category: ThingCategory, id: number, format: 'gif' | 'apng', scale?: number) => Promise<void>
  exportSheetsZip: (category: ThingCategory) => Promise<void>
  exportCwm: (size: number) => Promise<void>

  openItemsXml: () => Promise<void>
  saveItemsXml: () => Promise<void>
  openOtb: () => Promise<void>
  saveOtb: () => Promise<void>
  addMissingServerItems: () => number
  setServerItemName: (id: number, name: string) => void
  addServerItem: (id: number, name: string) => void
  removeServerItem: (id: number) => void
  applyServerFlags: () => void

  undo: () => void
  redo: () => void
  save: () => Promise<void>
  saveAs: (dir?: string) => Promise<void>
  exportThing: (category: ThingCategory, id: number) => Promise<void>
  exportSprite: (id: number) => Promise<void>
  exportAllSprites: () => Promise<void>
}

const VERSION_NAMES: Record<string, string> = {
  item: 'Item',
  outfit: 'Outfit',
  effect: 'Efecto',
  missile: 'Missile'
}

export function thingTitle(category: ThingCategory, id: number): string {
  return `${VERSION_NAMES[category]} ${id}`
}

function waitFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 16))
}

/** Guess a client version from a folder name such as "tibia-772" or "Tibia 15.10". */
function inferVersion(name: string): number | undefined {
  const dotted = /(\d{1,2})[._-](\d{1,2})/.exec(name)
  if (dotted) return Number(dotted[1]) * 100 + Number(dotted[2].padEnd(2, '0'))
  const plain = /(\d{3,4})/.exec(name)
  if (plain) return Number(plain[1])
  return undefined
}

function toMeta(files: ClientFiles, project: Project, datSize: number, sprSize: number): ClientMeta {
  return {
    dir: files.dir,
    name: basename(files.dir) || 'Cliente Tibia',
    datName: basename(files.datPath),
    sprName: basename(files.sprPath),
    datPath: files.datPath,
    sprPath: files.sprPath,
    version: project.version,
    label: project.label,
    counts: project.counts(),
    spriteCount: project.spr.count,
    datSignature: project.dat.signature,
    sprSignature: project.spr.signature,
    ambiguous: project.ambiguous,
    hasHiRes: project.hiRes.size > 0,
    datSize,
    sprSize
  }
}

/** Open a Tibia 11+ assets folder from the bytes read by the main process. */
function openAssets(files: ClientFiles, bytes: { appearances: Uint8Array; catalog: string }, onLoaded: () => void): Project {
  const assetsDir = files.assetsDir ?? files.dir
  return openAssetsProject({
    dir: files.dir,
    assetsDir,
    catalogPath: files.catalogPath ?? files.sprPath,
    appearancesPath: files.appearancesPath ?? files.datPath,
    catalog: parseCatalog(bytes.catalog),
    appearances: bytes.appearances,
    loadSheet: (file) => window.api.client.readSheet(assetsDir, file) as Promise<Uint8Array>,
    version: (() => {
      const inferred = inferVersion(basename(files.dir))
      return inferred && inferred >= 1100 ? inferred : 1287
    })(),
    onSheetLoaded: onLoaded
  })
}

const initialTabs: Tab[] = [
  { id: 'catalog', kind: 'view', title: 'Catálogo' },
  { id: 'sprites', kind: 'view', title: 'Sprites' }
]

const FAVORITES_KEY = 'spritework.favorites'
const THEME_KEY = 'spritework.theme'

function loadFavorites(): Record<string, true> {
  try {
    const parsed = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '{}') as Record<string, boolean>
    const out: Record<string, true> = {}
    for (const [key, value] of Object.entries(parsed)) if (value) out[key] = true
    return out
  } catch {
    return {}
  }
}

function saveFavorites(favorites: Record<string, true>): void {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites))
  } catch {
    /* ignore quota errors */
  }
}

function loadTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

function namesFromDocument(doc: ItemsXmlDocument | null): Record<number, string> {
  const names: Record<number, string> = {}
  if (!doc) return names
  for (const item of doc.items) {
    if (!item.name) continue
    names[item.id] = item.name
    if (item.fromId && item.toId) for (let id = item.fromId; id <= item.toId; id++) names[id] = item.name
  }
  return names
}

export const useAppStore = create<AppState>((set, get) => ({
  meta: null,
  project: null,
  rail: 'catalog',
  toolId: 'recolor',
  category: 'item',
  search: '',
  selection: null,
  spriteEditorId: null,
  tabs: initialTabs,
  activeTab: 'catalog',
  revision: 0,
  dirty: false,
  loading: null,
  history: [],
  future: [],
  toast: null,
  paletteOpen: false,
  aboutOpen: false,
  saveAsOpen: false,
  recent: [],
  multiIds: [],
  favorites: loadFavorites(),
  theme: loadTheme(),
  itemXml: null,
  itemXmlPath: null,
  itemNames: {},
  otb: null,
  otbPath: null,
  compare: null,

  setRail: (rail) => {
    set({ rail })
    if (rail === 'catalog' || rail === 'sprites' || rail === 'recent' || rail === 'tools' || rail === 'settings') {
      const exists = get().tabs.some((t) => t.id === rail)
      if (!exists) {
        const title =
          rail === 'catalog'
            ? 'Catálogo'
            : rail === 'sprites'
              ? 'Sprites'
              : rail === 'recent'
                ? 'Recientes'
                : rail === 'tools'
                  ? 'Herramientas'
                  : 'Ajustes'
        set({ tabs: [...get().tabs, { id: rail, kind: 'view', title } as Tab] })
      }
      set({ activeTab: rail })
    }
  },

  setTool: (toolId) => set({ toolId }),
  openTool: (toolId) => {
    set({ toolId })
    get().setRail('tools')
    void get().ensureAssetsLoaded()
  },

  ensureAssetsLoaded: async () => {
    const project = get().project
    if (!isAssetsProject(project) || project.archive.fullyLoaded) return
    if (get().loading) return
    set({ loading: 'Cargando hojas de sprites…' })
    try {
      await project.ensureAllSprites((done, total) => set({ loading: `Cargando hojas (${done}/${total})…` }))
    } finally {
      set({ loading: null })
      get().bump()
    }
  },

  setCategory: (category) => {
    set({ category, search: '', multiIds: [] })
    get().setRail('catalog')
  },
  setSearch: (search) => set({ search }),

  selectThing: (category, id, openTab = true) => {
    set({ selection: { category, id }, category, multiIds: [] })
    if (!openTab) return
    const tabId = `${category}:${id}`
    const tabs = get().tabs
    if (!tabs.some((t) => t.id === tabId)) {
      const tab: Tab = { id: tabId, kind: 'thing', title: thingTitle(category, id), category, thingId: id }
      set({ tabs: [...tabs, tab] })
    }
    set({ activeTab: tabId })
  },

  focusThing: (category, id) => set({ selection: { category, id }, category }),
  openSpriteEditor: (id) => set({ spriteEditorId: id }),
  closeSpriteEditor: () => set({ spriteEditorId: null }),

  activateTab: (id) => {
    const tab = get().tabs.find((t) => t.id === id)
    if (!tab) return
    set({ activeTab: id })
    if (tab.kind === 'thing') set({ selection: { category: tab.category as ThingCategory, id: tab.thingId }, category: tab.category as ThingCategory })
    if (tab.id === 'catalog' || tab.id === 'sprites' || tab.id === 'recent' || tab.id === 'tools' || tab.id === 'settings') {
      set({ rail: tab.id as Rail })
    }
  },

  closeTab: (id) => {
    if (id === 'catalog' || id === 'sprites') return
    const tabs = get().tabs.filter((t) => t.id !== id)
    set({ tabs })
    if (get().activeTab === id) set({ activeTab: 'catalog' })
  },

  setActiveTab: (id) => set({ activeTab: id }),
  bump: () => set({ revision: get().revision + 1 }),
  setToast: (toast) => set({ toast }),
  notify: (message, kind = 'info') => {
    const toast = { id: Date.now(), kind, message }
    set({ toast })
    setTimeout(() => {
      if (get().toast?.id === toast.id) set({ toast: null })
    }, 4200)
  },
  setPalette: (paletteOpen) => set({ paletteOpen }),
  setAbout: (aboutOpen) => set({ aboutOpen }),
  setSaveAsOpen: (saveAsOpen) => set({ saveAsOpen }),
  setLoading: (loading) => set({ loading }),

  openClientDialog: async () => {
    const result = (await window.api.client.openDialog()) as { canceled: boolean; client?: ClientFiles | { error: string } }
    if (result.canceled || !result.client) return
    if ('error' in result.client) {
      get().notify(result.client.error, 'error')
      return
    }
    await get().openClient(result.client.dir)
  },

  openClient: async (dir) => {
    set({ loading: 'Abriendo cliente…' })
    await waitFrame()
    try {
      const files = (await window.api.client.open(dir)) as ClientFiles | { error: string }
      if ('error' in files) {
        get().notify(files.error, 'error')
        set({ loading: null })
        return
      }
      set({ loading: 'Leyendo archivos…' })
      const bytes = (await window.api.client.read(files)) as
        | { kind: 'dat'; dat: Uint8Array; spr: Uint8Array; cwm?: Uint8Array }
        | { kind: 'assets'; appearances: Uint8Array; catalog: string; cwm?: Uint8Array }
      let project: Project
      if (bytes.kind === 'assets') {
        set({ loading: 'Analizando appearances.dat y catalog-content.json…' })
        await waitFrame()
        project = openAssets(files, bytes, () => get().bump())
      } else {
        set({ loading: 'Analizando Tibia.dat y Tibia.spr…' })
        await waitFrame()
        project = Project.open(bytes.dat, bytes.spr)
      }
      if (bytes.cwm) {
        set({ loading: 'Cargando sprites en alta resolución…' })
        await waitFrame()
        project.loadCwm(bytes.cwm)
      }
      const inferred = inferVersion(basename(files.dir))
      if (inferred && (inferred === project.version || project.sameSignatureVersions.includes(inferred))) {
        project.version = inferred
      }
      const meta = toMeta(
        files,
        project,
        bytes.kind === 'assets' ? bytes.appearances.byteLength : bytes.dat.byteLength,
        bytes.kind === 'assets' ? bytes.catalog.length : bytes.spr.byteLength
      )
      set({
        project,
        meta,
        loading: null,
        dirty: false,
        history: [],
        future: [],
        revision: get().revision + 1,
        selection: null,
        spriteEditorId: null,
        tabs: initialTabs,
        activeTab: 'catalog',
        rail: 'catalog',
        category: 'item',
        search: '',
        multiIds: [],
        compare: null
      })
      const overload = project.sameSignatureVersions
      const labelNote = overload.length ? ` · misma firma que ${overload.map((v) => versionLabel(v)).join(', ')}` : ''
      get().notify(
        `Cliente ${meta.label} cargado: ${meta.counts.item} items, ${meta.spriteCount} sprites${labelNote}`,
        'success'
      )
      const recent = (await window.api.recent.add({
        path: meta.dir,
        label: `${meta.name} · ${meta.label}`,
        version: meta.version,
        openedAt: Date.now()
      })) as AppState['recent']
      set({ recent })
    } catch (error) {
      console.error(error)
      set({ loading: null })
      get().notify(`No se pudo abrir el cliente: ${(error as Error).message}`, 'error')
    }
  },

  openDropped: async (paths) => {
    const result = (await window.api.client.resolveDropped(paths)) as
      | { client: ClientFiles }
      | { error: string }
    if ('error' in result) {
      get().notify(result.error, 'error')
      return
    }
    await get().openClient(result.client.dir)
  },

  loadRecent: async () => {
    const recent = (await window.api.recent.list()) as AppState['recent']
    set({ recent })
  },

  closeClient: () => {
    set({
      project: null,
      meta: null,
      selection: null,
      history: [],
      future: [],
      dirty: false,
      revision: get().revision + 1,
      activeTab: 'catalog',
      tabs: initialTabs,
      rail: 'catalog',
      multiIds: [],
      compare: null
    })
  },

  mutateThing: (label, fn) => {
    const { project, selection } = get()
    if (!project || !selection) return
    const current = project.get(selection.category, selection.id)
    if (!current) return
    const before = structuredClone(current)
    const next = structuredClone(current)
    fn(next)
    project.replace(next)
    const entry: HistoryEntry = {
      label,
      undo: () => {
        project.replace(structuredClone(before))
        get().bump()
      },
      redo: () => {
        project.replace(structuredClone(next))
        get().bump()
      }
    }
    set({ history: [...get().history, entry].slice(-200), future: [], dirty: true })
    get().bump()
  },

  setThing: (thing, label) => {
    const { project } = get()
    if (!project) return
    const current = project.get(thing.category, thing.id)
    if (!current) return
    const before = structuredClone(current)
    project.replace(structuredClone(thing))
    const after = structuredClone(thing)
    set({
      history: [
        ...get().history,
        {
          label,
          undo: () => {
            project.replace(structuredClone(before))
            get().bump()
          },
          redo: () => {
            project.replace(structuredClone(after))
            get().bump()
          }
        }
      ].slice(-200),
      future: [],
      dirty: true
    })
    get().bump()
  },

  setSpritePixels: (id, rgba, label) => {
    const { project } = get()
    if (!project) return
    const before = project.spr.getPixels(id).slice()
    const after = rgba.slice()
    project.spr.setPixels(id, after)
    set({
      history: [
        ...get().history,
        {
          label,
          undo: () => {
            project.spr.setPixels(id, before)
            get().bump()
          },
          redo: () => {
            project.spr.setPixels(id, after)
            get().bump()
          }
        }
      ].slice(-200),
      future: [],
      dirty: true
    })
    get().bump()
  },

  importSprites: async (files) => {
    const { project } = get()
    if (!project) return 0
    let first = 0
    for (const file of files) {
      const image = await decodeImageFile(file.data)
      const id = project.addSpriteImage(image, 'bilinear')
      if (!first) first = id
    }
    if (first) {
      get().notify(`${files.length} sprite(s) importado(s)`, 'success')
      set({ dirty: true, spriteEditorId: first, rail: 'sprites', activeTab: 'sprites' })
      get().bump()
    }
    return first
  },

  replaceSpriteFromImage: async (id, data) => {
    const { project } = get()
    if (!project) return
    const image = await decodeImageFile(data)
    project.setSpriteImage(id, image, 'bilinear')
    set({ dirty: true })
    get().bump()
    get().notify(`Sprite ${id} reemplazado`, 'success')
  },

  undo: () => {
    const entry = get().history[get().history.length - 1]
    if (!entry) return
    entry.undo()
    set({ history: get().history.slice(0, -1), future: [...get().future, entry], dirty: true })
    get().notify(`Deshecho: ${entry.label}`)
  },

  redo: () => {
    const entry = get().future[get().future.length - 1]
    if (!entry) return
    entry.redo()
    set({ future: get().future.slice(0, -1), history: [...get().history, entry], dirty: true })
    get().notify(`Rehecho: ${entry.label}`)
  },

  save: async () => {
    const { project, meta } = get()
    if (!project || !meta) return
    try {
      if (isAssetsProject(project)) {
        set({ loading: 'Preparando hojas de sprites…' })
        await project.prepareSave()
        set({ loading: 'Compilando appearances.dat…' })
        await waitFrame()
        const result = project.compileAssets()
        set({ loading: 'Guardando assets…' })
        const res = (await window.api.client.saveAssets({
          dir: meta.dir,
          appearances: result.appearances,
          catalog: result.catalog,
          sheets: result.sheets
        })) as { folder: string; backup: string; sheets: number }
        project.markSaved(result.appearances)
        set({ dirty: false, loading: null })
        get().notify(`Assets guardados: ${res.sheets} hoja(s) nueva(s). Backup en ${basename(res.backup)}`, 'success')
        return
      }
      set({ loading: 'Compilando cliente…' })
      await waitFrame()
      const result = project.compile()
      const res = (await window.api.client.save({
        dir: meta.dir,
        datName: meta.datName,
        sprName: meta.sprName,
        dat: result.dat,
        sprParts: result.spr
      })) as { datPath: string; sprPath: string; backup: string }
      set({ dirty: false, loading: null })
      get().notify(`Cliente guardado. Backup en ${basename(res.backup)}`, 'success')
    } catch (error) {
      console.error(error)
      set({ loading: null })
      get().notify(`Error al guardar: ${(error as Error).message}`, 'error')
    }
  },

  saveAs: async (dir) => {
    const { project, meta } = get()
    if (!project) return
    try {
      if (isAssetsProject(project)) {
        set({ loading: 'Preparando hojas de sprites…' })
        await project.prepareSave()
        const result = project.compileAssets()
        const res = (await window.api.client.saveAssets({
          dir: meta?.dir ?? dir,
          targetDir: dir,
          appearances: result.appearances,
          catalog: result.catalog,
          sheets: result.sheets
        })) as { folder: string; backup: string; sheets: number }
        set({ loading: null, saveAsOpen: false })
        get().notify(`Assets exportados a ${res.folder}`, 'success')
        return
      }
      set({ loading: 'Compilando cliente…' })
      await waitFrame()
      const result = project.compile()
      const res = (await window.api.dialog.saveFiles({
        title: 'Guardar cliente como…',
        defaultPath: dir,
        files: [
          { name: 'Tibia.dat', data: result.dat },
          { name: 'Tibia.spr', data: new Uint8Array(await new Blob(result.spr as BlobPart[]).arrayBuffer()) }
        ]
      })) as { canceled: boolean; dir?: string }
      set({ loading: null, saveAsOpen: false })
      if (!res.canceled) get().notify('Cliente exportado correctamente', 'success')
    } catch (error) {
      set({ loading: null, saveAsOpen: false })
      get().notify(`Error al exportar: ${(error as Error).message}`, 'error')
    }
  },

  exportThing: async (category, id) => {
    const { project } = get()
    if (!project) return
    const thing = project.get(category, id)
    if (!thing) return
    const sheet = renderSheet(thing, project.spr, 0)
    const canvas = imageToCanvas(sheet)
    const data = await canvasToPng(canvas)
    await window.api.dialog.saveFiles({
      title: 'Exportar hoja de sprites',
      files: [{ name: `${category}-${id}.png`, data }]
    })
    get().notify(`Hoja de ${thingTitle(category, id)} exportada`, 'success')
  },

  exportSprite: async (id) => {
    const { project } = get()
    if (!project) return
    const pixels = project.spr.getPixels(id)
    const canvas = imageToCanvas({ width: SPRITE_SIZE, height: SPRITE_SIZE, data: pixels }, 1)
    const data = await canvasToPng(canvas)
    await window.api.dialog.saveFiles({ title: 'Exportar sprite', files: [{ name: `sprite-${id}.png`, data }] })
    get().notify(`Sprite ${id} exportado`, 'success')
  },

  exportAllSprites: async () => {
    const { project } = get()
    if (!project) return
    const count = project.spr.count
    const files: Array<{ name: string; data: Uint8Array }> = []
    set({ loading: `Exportando sprites (0/${count})…` })
    for (let id = 1; id <= count; id++) {
      if (project.spr.isEmpty(id)) continue
      const canvas = imageToCanvas({ width: SPRITE_SIZE, height: SPRITE_SIZE, data: project.spr.getPixels(id) }, 1)
      files.push({ name: `${id}.png`, data: await canvasToPng(canvas) })
      if (id % 250 === 0) {
        set({ loading: `Exportando sprites (${id}/${count})…` })
        await waitFrame()
      }
    }
    set({ loading: 'Guardando archivos…' })
    await window.api.dialog.saveFiles({ title: 'Exportar todos los sprites', files })
    set({ loading: null })
    get().notify(`${files.length} sprites exportados`, 'success')
  },

  setMulti: (multiIds) => set({ multiIds }),
  toggleMulti: (id, additive) => {
    const current = get().multiIds
    if (!additive) {
      set({ multiIds: [id] })
      return
    }
    set({ multiIds: current.includes(id) ? current.filter((v) => v !== id) : [...current, id] })
  },
  clearMulti: () => set({ multiIds: [] }),
  toggleFavorite: (category, id) => {
    const key = `${category}:${id}` as const
    const favorites = { ...get().favorites }
    if (favorites[key]) delete favorites[key]
    else favorites[key] = true
    saveFavorites(favorites)
    set({ favorites })
  },
  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      /* ignore */
    }
    set({ theme })
  },

  bulkMutate: (label, fn, ids) => {
    const { project, category, selection, multiIds } = get()
    if (!project) return
    const targets = ids && ids.length ? ids : multiIds.length ? multiIds : selection?.category === category ? [selection.id] : []
    if (!targets.length) {
      get().notify('Selecciona al menos un elemento (Ctrl+clic para varios)', 'error')
      return
    }
    const changes: Array<{ id: number; before: ThingType; after: ThingType }> = []
    for (const id of targets) {
      const current = project.get(category, id)
      if (!current) continue
      const before = structuredClone(current)
      const next = structuredClone(current)
      fn(next, id)
      if (JSON.stringify(before) === JSON.stringify(next)) continue
      project.replace(next)
      changes.push({ id, before, after: next })
    }
    if (!changes.length) {
      get().notify('No hubo cambios')
      return
    }
    const undo = () => {
      for (const change of changes) project.replace(structuredClone(change.before))
      get().bump()
    }
    const redo = () => {
      for (const change of changes) project.replace(structuredClone(change.after))
      get().bump()
    }
    set({ history: [...get().history, { label, undo, redo }].slice(-200), future: [], dirty: true })
    get().bump()
    get().notify(`${label}: ${changes.length} elemento(s)`, 'success')
  },

  applyLook: (lookId, options = {}, ids) => {
    const { project, category, selection, multiIds } = get()
    if (!project) return
    const look = lookById(lookId)
    if (!look) return
    const targets = ids && ids.length ? ids : multiIds.length ? multiIds : selection?.category === category ? [selection.id] : []
    if (!targets.length) {
      get().notify('Selecciona un elemento para recolorear', 'error')
      return
    }
    const amount = options.amount ?? 1
    const keepOutline = options.keepOutline ?? true
    const stretch = options.stretch ?? true
    const copies = Math.max(1, Math.min(16, options.copies ?? 1))
    const includeOriginal = options.includeOriginal ?? true
    const frameStep = 6
    const run = () => {
      const pixels = new Map<number, { before: Uint8Array; after: Uint8Array }>()
      const addedThings: ThingType[] = []
      const addedSprites: number[] = []
      const sources = targets
        .map((id) => project.get(category, id))
        .filter((thing): thing is ThingType => Boolean(thing))
      if (includeOriginal) {
        for (const thing of sources) {
          for (const group of thing.groups) {
            for (const spriteId of group.sprites) {
              if (!spriteId || pixels.has(spriteId)) continue
              const before = project.spr.getPixels(spriteId)
              const after = applyLook(before, look, {
                amount,
                keepOutline,
                stretch,
                frame: (options.frame ?? 0) + 0
              })
              project.spr.setPixels(spriteId, after)
              pixels.set(spriteId, { before, after })
            }
          }
        }
      }
      if (copies > 1) {
        for (const source of sources) {
          for (let copy = 1; copy < copies; copy++) {
            const clone = project.duplicate(category, source.id)
            const map = new Map<number, number>()
            for (const group of clone.groups) {
              group.sprites = group.sprites.map((spriteId) => {
                if (!spriteId) return 0
                const existing = map.get(spriteId)
                if (existing !== undefined) return existing
                const before = project.spr.getPixels(spriteId)
                const after = applyLook(before, look, {
                  amount,
                  keepOutline,
                  stretch,
                  frame: (options.frame ?? 0) + copy * frameStep
                })
                const id = project.spr.add(after)
                map.set(spriteId, id)
                addedSprites.push(id)
                return id
              })
            }
            project.replace(clone)
            addedThings.push(clone)
          }
        }
      }
      return { pixels, addedThings, addedSprites }
    }
    let state = run()
    const undo = () => {
      for (const [spriteId, change] of state.pixels) project.spr.setPixels(spriteId, change.before)
      for (const thing of [...state.addedThings].reverse()) project.remove(category, thing.id)
      for (const spriteId of state.addedSprites) project.spr.clear(spriteId)
      get().bump()
    }
    const redo = () => {
      state = run()
      get().bump()
    }
    set({ history: [...get().history, { label: `Recolorear (${look.name})`, undo, redo }].slice(-200), future: [], dirty: true })
    get().bump()
    get().notify(`Look «${look.name}» aplicado a ${targets.length} elemento(s)`, 'success')
  },

  transformThings: (label, fn, ids) => {
    const { project, category, selection, multiIds } = get()
    if (!project) return
    const targets = ids && ids.length ? ids : multiIds.length ? multiIds : selection?.category === category ? [selection.id] : []
    if (!targets.length) {
      get().notify('Selecciona un elemento primero', 'error')
      return
    }
    const changes = new Map<number, { before: Uint8Array; after: Uint8Array }>()
    for (const id of targets) {
      const thing = project.get(category, id)
      if (!thing) continue
      for (const group of thing.groups) {
        for (const spriteId of group.sprites) {
          if (!spriteId || changes.has(spriteId)) continue
          const before = project.spr.getPixels(spriteId)
          const after = fn(before.slice(), spriteId)
          project.spr.setPixels(spriteId, after)
          changes.set(spriteId, { before, after })
        }
      }
    }
    if (!changes.size) return
    const undo = () => {
      for (const [spriteId, change] of changes) project.spr.setPixels(spriteId, change.before)
      get().bump()
    }
    const redo = () => {
      for (const [spriteId, change] of changes) project.spr.setPixels(spriteId, change.after)
      get().bump()
    }
    set({ history: [...get().history, { label, undo, redo }].slice(-200), future: [], dirty: true })
    get().bump()
    get().notify(`${label}: ${changes.size} sprites`, 'success')
  },

  copyFrom: (source, targets, mode) => {
    const { project } = get()
    if (!project) return
    const src = project.get(source.category, source.id)
    if (!src) return
    const changes: Array<{ id: number; before: ThingType; after: ThingType }> = []
    for (const id of targets) {
      const current = project.get(source.category, id)
      if (!current) continue
      if (current.id === src.id && current.category === src.category) continue
      const before = structuredClone(current)
      const next = structuredClone(current)
      if (mode === 'flags' || mode === 'both') next.flags = structuredClone(src.flags)
      if (mode === 'look' || mode === 'both') next.groups = structuredClone(src.groups)
      project.replace(next)
      changes.push({ id, before, after: next })
    }
    if (!changes.length) return
    const undo = () => {
      for (const change of changes) project.replace(structuredClone(change.before))
      get().bump()
    }
    const redo = () => {
      for (const change of changes) project.replace(structuredClone(change.after))
      get().bump()
    }
    set({
      history: [...get().history, { label: `Copiar ${mode === 'flags' ? 'propiedades' : mode === 'look' ? 'look' : 'propiedades y look'}`, undo, redo }].slice(-200),
      future: [],
      dirty: true
    })
    get().bump()
    get().notify(`Copiado a ${changes.length} elemento(s)`, 'success')
  },

  deleteThings: (category, ids) => {
    const { project } = get()
    if (!project || !ids.length) return
    const removed = ids
      .map((id) => project.get(category, id))
      .filter((thing): thing is ThingType => Boolean(thing))
      .map((thing) => structuredClone(thing))
    if (!removed.length) return
    const first = FIRST_ID[category]
    const redo = () => {
      for (const thing of [...removed].sort((a, b) => b.id - a.id)) project.remove(category, thing.id)
      get().bump()
    }
    const undo = () => {
      const list = project.list(category)
      for (const thing of [...removed].sort((a, b) => a.id - b.id)) {
        while (first + list.length - 1 < thing.id) project.add(category)
        project.replace(structuredClone(thing))
      }
      get().bump()
    }
    redo()
    set({
      history: [...get().history, { label: `Eliminar ${removed.length} elemento(s)`, undo, redo }].slice(-200),
      future: [],
      dirty: true,
      selection: get().selection && ids.includes(get().selection!.id) && get().selection!.category === category ? null : get().selection,
      multiIds: get().multiIds.filter((id) => !ids.includes(id))
    })
    get().notify(`${removed.length} elemento(s) eliminado(s)`, 'success')
  },

  duplicateThings: (category, ids) => {
    const { project } = get()
    if (!project || !ids.length) return
    const run = () => {
      const added: ThingType[] = []
      for (const id of ids) {
        const source = project.get(category, id)
        if (!source) continue
        added.push(project.duplicate(category, id))
      }
      return added
    }
    let added = run()
    const undo = () => {
      for (const thing of [...added].reverse()) project.remove(category, thing.id)
      get().bump()
    }
    const redo = () => {
      added = run()
      get().bump()
    }
    set({ history: [...get().history, { label: `Duplicar ${ids.length} elemento(s)`, undo, redo }].slice(-200), future: [], dirty: true })
    get().bump()
    get().notify(`${added.length} elemento(s) duplicado(s)`, 'success')
  },

  createThingFromImage: (category, image, options = {}) => {
    const { project, history } = get()
    if (!project) return 0
    const frames = Math.max(1, options.frames ?? 1)
    const tileSize = options.tileSize ?? SPRITE_SIZE
    const images: FrameImage[] = []
    for (let frame = 0; frame < frames; frame++) {
      const imageForFrame =
        frames > 1
          ? cropImage(image, Math.floor((image.width / frames) * frame), 0, Math.floor(image.width / frames), image.height)
          : image
      images.push({
        image: imageForFrame,
        frame,
        patternX: options.patternX ? 0 : undefined,
        patternY: options.patternY ? 0 : undefined,
        patternZ: options.patternZ ? 0 : undefined
      })
    }
    const group = project.buildGroup(images, {
      tileSize,
      frames,
      patternX: options.patternX ?? 1,
      patternY: options.patternY ?? 1,
      patternZ: options.patternZ ?? 1,
      layers: options.layers ?? 1
    })
    if (frames > 1) {
      const ms = Math.max(20, options.animationMs ?? 300)
      group.animation = { mode: 0, loopCount: 0, startFrame: 0, durations: Array.from({ length: frames }, () => ({ min: ms, max: ms })) }
    }
    const flags = structuredClone(options.flags ?? {})
    if (frames > 1 && category === 'effect') (flags as ThingFlags).animateAlways = true
    const thing = project.add(category, { flags, groups: [group] })
    const spriteIds = new Set<number>()
    for (const g of thing.groups) for (const sid of g.sprites) if (sid) spriteIds.add(sid)
    const undo = () => {
      project.remove(category, thing.id)
      get().bump()
    }
    const redo = () => {
      project.add(category, { flags: structuredClone(thing.flags), groups: structuredClone(thing.groups) })
      get().bump()
    }
    set({ history: [...history, { label: `Crear ${category} ${thing.id}`, undo, redo }].slice(-200), future: [], dirty: true })
    get().bump()
    return thing.id
  },

  createThingFromParts: (category, parts, options = {}) => {
    const { project, history } = get()
    if (!project || !parts.length) return 0
    const group = project.buildGroup(parts, {
      tileSize: options.tileSize ?? SPRITE_SIZE,
      frames: options.frames,
      patternX: options.patternX,
      patternY: options.patternY,
      patternZ: options.patternZ,
      layers: options.layers
    })
    if (group.frames > 1) {
      const ms = Math.max(20, options.animationMs ?? 300)
      group.animation = {
        mode: 0,
        loopCount: 0,
        startFrame: 0,
        durations: Array.from({ length: group.frames }, () => ({ min: ms, max: ms }))
      }
    }
    const flags = structuredClone(options.flags ?? {})
    if (group.frames > 1 && category === 'effect') (flags as ThingFlags).animateAlways = true
    const thing = project.add(category, { flags, groups: [group] })
    const undo = () => {
      project.remove(category, thing.id)
      get().bump()
    }
    const redo = () => {
      project.add(category, { flags: structuredClone(thing.flags), groups: structuredClone(thing.groups) })
      get().bump()
    }
    set({ history: [...history, { label: `Crear ${category} ${thing.id}`, undo, redo }].slice(-200), future: [], dirty: true })
    get().bump()
    return thing.id
  },

  createThingsFromImages: async (category, files, options = {}) => {
    const created: number[] = []
    for (const file of files) {
      const image = await decodeImageFile(file.data)
      const id = get().createThingFromImage(category, image, options)
      if (id) created.push(id)
    }
    if (created.length) get().notify(`${created.length} ${category}(s) creado(s) desde imágenes`, 'success')
    return created
  },

  findSimilar: (image) => {
    const { project } = get()
    if (!project) return []
    return findSimilarSprites(project, image, { limit: 60 })
  },

  mergeDuplicateSprites: () => {
    const { project } = get()
    if (!project) return 0
    const groups = duplicateSpriteGroups(project)
    if (!groups.length) {
      get().notify('No hay sprites duplicados')
      return 0
    }
    const remap = new Map<number, number>()
    for (const group of groups) for (const duplicate of group.duplicates) remap.set(duplicate, group.keep)
    const changes: Array<{ category: ThingCategory; id: number; groupIndex: number; before: number[]; after: number[] }> = []
    const cleared: Array<{ id: number; pixels: Uint8Array }> = []
    for (const category of ['item', 'outfit', 'effect', 'missile'] as const) {
      for (const thing of project.list(category)) {
        thing.groups.forEach((group, groupIndex) => {
          const after = group.sprites.map((spriteId) => remap.get(spriteId) ?? spriteId)
          if (after.some((spriteId, index) => spriteId !== group.sprites[index])) {
            changes.push({ category, id: thing.id, groupIndex, before: [...group.sprites], after })
            group.sprites = after
          }
        })
      }
    }
    for (const [duplicate] of remap) {
      cleared.push({ id: duplicate, pixels: project.spr.getPixels(duplicate) })
      project.spr.clear(duplicate)
    }
    const undo = () => {
      for (const change of changes) {
        const thing = project.get(change.category, change.id)
        if (thing?.groups[change.groupIndex]) thing.groups[change.groupIndex].sprites = [...change.before]
      }
      for (const sprite of cleared) project.spr.setPixels(sprite.id, sprite.pixels)
      get().bump()
    }
    const redo = () => {
      for (const change of changes) {
        const thing = project.get(change.category, change.id)
        if (thing?.groups[change.groupIndex]) thing.groups[change.groupIndex].sprites = [...change.after]
      }
      for (const sprite of cleared) project.spr.clear(sprite.id)
      get().bump()
    }
    set({ history: [...get().history, { label: 'Fusionar sprites duplicados', undo, redo }].slice(-200), future: [], dirty: true })
    get().bump()
    const count = remap.size
    get().notify(`${count} sprites duplicados fusionados`, 'success')
    return count
  },

  removeUnusedSprites: () => {
    const { project } = get()
    if (!project) return 0
    const ids = unusedSpriteIds(project)
    if (!ids.length) {
      get().notify('No hay sprites sin usar')
      return 0
    }
    const pixels = ids.map((id) => ({ id, pixels: project.spr.getPixels(id) }))
    const redo = () => {
      for (const id of ids) project.spr.clear(id)
      get().bump()
    }
    const undo = () => {
      for (const sprite of pixels) project.spr.setPixels(sprite.id, sprite.pixels)
      get().bump()
    }
    redo()
    set({ history: [...get().history, { label: 'Eliminar sprites sin usar', undo, redo }].slice(-200), future: [], dirty: true })
    get().notify(`${ids.length} sprites sin usar eliminados`, 'success')
    return ids.length
  },

  jumpHistory: (index) => {
    const target = Math.max(0, Math.min(get().history.length + get().future.length, index))
    while (get().history.length > target) get().undo()
    while (get().history.length < target) get().redo()
  },

  openCompareDialog: async () => {
    const { project } = get()
    if (!project) return
    try {
      const result = (await window.api.client.openDialog()) as { canceled: boolean; client?: ClientFiles | { error: string } }
      if (result.canceled || !result.client) return
      if ('error' in result.client) {
        get().notify(result.client.error, 'error')
        return
      }
      set({ loading: 'Leyendo cliente de comparación…' })
      const files = (await window.api.client.open(result.client.dir)) as ClientFiles | { error: string }
      if ('error' in files) {
        set({ loading: null })
        get().notify(files.error, 'error')
        return
      }
      const bytes = (await window.api.client.read(files)) as
        | { kind: 'dat'; dat: Uint8Array; spr: Uint8Array }
        | { kind: 'assets'; appearances: Uint8Array; catalog: string }
      const other =
        bytes.kind === 'assets' ? openAssets(files, bytes, () => get().bump()) : Project.open(bytes.dat, bytes.spr)
      const datDiff = diffDat(project.dat, other.dat)
      const spriteDiff = diffSprites(project.spr, other.spr)
      const otherSize = bytes.kind === 'assets' ? bytes.appearances.byteLength : bytes.dat.byteLength
      const otherSprSize = bytes.kind === 'assets' ? bytes.catalog.length : bytes.spr.byteLength
      set({
        compare: {
          project: other,
          meta: toMeta(files, other, otherSize, otherSprSize),
          datDiff,
          spriteDiff
        },
        loading: null
      })
      get().notify(`Comparando con ${other.label}: ${datDiff.changed.length} cambios`, 'success')
    } catch (error) {
      set({ loading: null })
      get().notify(`No se pudo comparar: ${(error as Error).message}`, 'error')
    }
  },

  closeCompare: () => set({ compare: null }),

  importFromCompare: (category, id) => {
    const { project, compare } = get()
    if (!project || !compare) return
    const source = compare.project.get(category, id)
    if (!source) return
    const apply = () => {
      const result = project.importThing(compare.project, structuredClone(source), category)
      return result.thing
    }
    let added = apply()
    const undo = () => {
      project.remove(category, added.id)
      get().bump()
    }
    const redo = () => {
      added = apply()
      get().bump()
    }
    set({ history: [...get().history, { label: `Importar ${category} ${id}`, undo, redo }].slice(-200), future: [], dirty: true })
    get().bump()
    get().notify(`${category} ${id} importado como ${added.id}`, 'success')
  },

  exportClientZip: async (options = {}) => {
    const { project, meta } = get()
    if (!project || !meta) return
    try {
      if (isAssetsProject(project)) {
        set({ loading: 'Preparando hojas…' })
        await project.prepareSave()
        const result = project.compileAssets()
        const files: Record<string, Uint8Array> = {
          'appearances.dat': result.appearances,
          'catalog-content.json': strToU8(result.catalog)
        }
        const rewritten = new Map(result.sheets.map((sheet) => [sheet.file, sheet.data]))
        const all = project.source.catalog.sheets
        let done = 0
        for (const sheet of all) {
          const data =
            rewritten.get(sheet.file) ??
            (await (window.api.client.readSheet(project.source.assetsDir, sheet.file) as Promise<Uint8Array>))
          files[sheet.file] = data
          done++
          if (done % 20 === 0) set({ loading: `Empaquetando hojas (${done}/${all.length})…` })
        }
        for (const sheet of result.sheets) files[sheet.file] = sheet.data
        const zipped = zipSync(files, { level: 1 })
        const saved = (await window.api.dialog.saveFile({
          title: 'Guardar assets como ZIP',
          defaultPath: `${meta.name}-assets.zip`,
          filters: [{ name: 'ZIP', extensions: ['zip'] }],
          data: zipped
        })) as { canceled: boolean }
        set({ loading: null })
        if (!saved.canceled) get().notify(`ZIP exportado (${Object.keys(files).length} archivos)`, 'success')
        return
      }
      set({ loading: 'Empaquetando cliente…' })
      await waitFrame()
      const result = buildClientZip(project, {
        includeClient: options.includeClient ?? true,
        includeSprites: options.includeSprites ?? true,
        onProgress: (done, total) => set({ loading: `Empaquetando (${done}/${total})…` })
      })
      const saved = (await window.api.dialog.saveFile({
        title: 'Guardar cliente como ZIP',
        defaultPath: `${meta.name}-export.zip`,
        filters: [{ name: 'ZIP', extensions: ['zip'] }],
        data: result.data
      })) as { canceled: boolean; path?: string }
      set({ loading: null })
      if (!saved.canceled) get().notify(`ZIP exportado (${result.files} archivos)`, 'success')
    } catch (error) {
      set({ loading: null })
      get().notify(`Error al exportar ZIP: ${(error as Error).message}`, 'error')
    }
  },

  convertToAssets: async (version = 1287) => {
    const { project } = get()
    if (!project) return
    if (isAssetsProject(project)) {
      get().notify('Este cliente ya usa assets 11+.', 'info')
      return
    }
    try {
      set({ loading: 'Convirtiendo a assets 11+…' })
      await waitFrame()
      const result = await buildAssetsFromProject(project, {
        version,
        onProgress: (done, total) => set({ loading: `Convirtiendo a assets 11+ (${done}/${total})…` })
      })
      const saved = (await window.api.dialog.saveFiles({
        title: 'Guardar carpeta de assets 11+',
        files: [
          { name: 'appearances.dat', data: result.appearances },
          { name: 'catalog-content.json', data: new TextEncoder().encode(result.catalog) },
          ...result.sheets
        ]
      })) as { canceled: boolean; dir?: string }
      set({ loading: null })
      if (!saved.canceled) {
        get().notify(`Assets 11+ exportados: ${result.sheets.length} hojas y ${result.spriteCount} sprites`, 'success')
      }
    } catch (error) {
      set({ loading: null })
      get().notify(`Error al convertir: ${(error as Error).message}`, 'error')
    }
  },

  exportAnimation: async (category, id, format, scale = 1) => {
    const { project } = get()
    if (!project) return
    const thing = project.get(category, id)
    if (!thing) return
    try {
      set({ loading: `Codificando ${format.toUpperCase()}…` })
      await waitFrame()
      const frames = animationFrames(thing, project, { scale })
      const data = format === 'gif' ? encodeGif(frames) : encodeApng(frames)
      const saved = (await window.api.dialog.saveFile({
        title: `Exportar animación ${format.toUpperCase()}`,
        defaultPath: `${category}-${id}.${format}`,
        filters: [{ name: format.toUpperCase(), extensions: [format] }],
        data
      })) as { canceled: boolean }
      set({ loading: null })
      if (!saved.canceled) get().notify(`Animación exportada (${frames.length} frames)`, 'success')
    } catch (error) {
      set({ loading: null })
      get().notify(`Error al exportar animación: ${(error as Error).message}`, 'error')
    }
  },

  exportSheetsZip: async (category) => {
    const { project } = get()
    if (!project) return
    try {
      set({ loading: `Exportando hojas de ${category}…` })
      await waitFrame()
      const result = buildAnimationSheetsZip(project, category)
      const saved = (await window.api.dialog.saveFile({
        title: `Exportar hojas de ${category}`,
        defaultPath: `${category}-sheets.zip`,
        filters: [{ name: 'ZIP', extensions: ['zip'] }],
        data: result.data
      })) as { canceled: boolean }
      set({ loading: null })
      if (!saved.canceled) get().notify(`${result.files} hojas exportadas`, 'success')
    } catch (error) {
      set({ loading: null })
      get().notify(`Error al exportar hojas: ${(error as Error).message}`, 'error')
    }
  },

  exportCwm: async (size) => {
    const { project } = get()
    if (!project) return
    try {
      set({ loading: `Generando CWM ${size}×${size}…` })
      await waitFrame()
      const data = await project.buildCwmAsync({
        size,
        onProgress: async (done, total) => {
          if (done % 500 === 0) set({ loading: `Generando CWM (${done}/${total})…` })
        }
      })
      const saved = (await window.api.dialog.saveFile({
        title: 'Guardar Tibia.cwm',
        defaultPath: 'Tibia.cwm',
        filters: [{ name: 'CWM', extensions: ['cwm'] }],
        data
      })) as { canceled: boolean }
      set({ loading: null })
      if (!saved.canceled) get().notify(`CWM ${size}×${size} exportado`, 'success')
    } catch (error) {
      set({ loading: null })
      get().notify(`Error al exportar CWM: ${(error as Error).message}`, 'error')
    }
  },

  openItemsXml: async () => {
    try {
      const result = (await window.api.dialog.openFile({
        title: 'Abrir items.xml del servidor',
        filters: [{ name: 'items.xml', extensions: ['xml'] }]
      })) as { canceled: boolean; path?: string; data?: Uint8Array }
      if (result.canceled || !result.data) return
      const doc = parseItemsXml(new TextDecoder().decode(result.data))
      set({ itemXml: doc, itemXmlPath: result.path ?? null, itemNames: namesFromDocument(doc) })
      get().notify(`${doc.items.length} entradas de items.xml cargadas (${doc.ranges} rangos)`, 'success')
    } catch (error) {
      get().notify(`No se pudo leer items.xml: ${(error as Error).message}`, 'error')
    }
  },

  saveItemsXml: async () => {
    const { itemXml, itemXmlPath } = get()
    if (!itemXml) {
      get().notify('Primero abre un items.xml', 'error')
      return
    }
    const text = serializeItemsXml(itemXml)
    const saved = (await window.api.dialog.saveFile({
      title: 'Guardar items.xml',
      defaultPath: itemXmlPath ?? 'items.xml',
      filters: [{ name: 'items.xml', extensions: ['xml'] }],
      data: new TextEncoder().encode(text)
    })) as { canceled: boolean; path?: string }
    if (!saved.canceled) {
      if (saved.path) set({ itemXmlPath: saved.path })
      get().notify('items.xml guardado', 'success')
    }
  },

  openOtb: async () => {
    try {
      const result = (await window.api.dialog.openFile({
        title: 'Abrir items.otb del servidor',
        filters: [{ name: 'items.otb', extensions: ['otb'] }]
      })) as { canceled: boolean; path?: string; data?: Uint8Array }
      if (result.canceled || !result.data) return
      const file = readOtb(result.data)
      set({ otb: file, otbPath: result.path ?? null })
      get().notify(
        `items.otb cargado: ${file.items.length.toLocaleString('es')} items · OTB ${file.version.major}.${file.version.minor}.${file.version.build}`,
        'success'
      )
    } catch (error) {
      get().notify(`No se pudo leer items.otb: ${(error as Error).message}`, 'error')
    }
  },

  saveOtb: async () => {
    const { otb, otbPath } = get()
    if (!otb) {
      get().notify('Primero abre un items.otb', 'error')
      return
    }
    try {
      const data = writeOtb(otb)
      const saved = (await window.api.dialog.saveFile({
        title: 'Guardar items.otb',
        defaultPath: otbPath ?? 'items.otb',
        filters: [{ name: 'items.otb', extensions: ['otb'] }],
        data
      })) as { canceled: boolean; path?: string }
      if (!saved.canceled) {
        if (saved.path) set({ otbPath: saved.path })
        get().notify(`items.otb guardado (${otb.items.length.toLocaleString('es')} items)`, 'success')
      }
    } catch (error) {
      get().notify(`No se pudo guardar items.otb: ${(error as Error).message}`, 'error')
    }
  },

  addMissingServerItems: () => {
    const { otb, project, itemNames } = get()
    if (!otb || !project) return 0
    const entries = project.list('item').map((thing) => ({ clientId: thing.id, name: itemNames[thing.id] }))
    const added = addServerItemsForAll(otb, entries)
    set({ otb: { ...otb, items: [...otb.items] } })
    get().notify(`${added} items del servidor añadidos a items.otb`, 'success')
    return added
  },

  setServerItemName: (id, name) => {
    const { itemXml } = get()
    if (!itemXml) return
    const item = itemXml.byId.get(id)
    if (!item) return
    item.attributes.name = name
    if (item.fromId && item.toId) {
      for (let i = item.fromId; i <= item.toId; i++) {
        const entry = itemXml.byId.get(i)
        if (entry === item) get().itemNames[i] = name
      }
    }
    set({ itemXml: { ...itemXml }, itemNames: { ...get().itemNames, [id]: name } })
  },

  addServerItem: (id, name) => {
    const { itemXml } = get()
    if (!itemXml) return
    const existing = itemXml.byId.get(id)
    if (existing) {
      get().setServerItemName(id, name)
      return
    }
    const item = { id, name, attributes: { id: String(id), name }, inner: '' }
    const items = [...itemXml.items, item]
    const byId = new Map(itemXml.byId)
    byId.set(id, item)
    set({ itemXml: { ...itemXml, items, byId }, itemNames: { ...get().itemNames, [id]: name } })
  },

  removeServerItem: (id) => {
    const { itemXml, itemNames } = get()
    if (!itemXml) return
    const target = itemXml.byId.get(id)
    if (!target) return
    const items = itemXml.items.filter((item) => item !== target)
    const byId = new Map<number, (typeof itemXml.items)[number]>()
    for (const item of items) {
      byId.set(item.id, item)
      if (item.fromId && item.toId) for (let i = item.fromId; i <= item.toId; i++) byId.set(i, item)
    }
    const names = { ...itemNames }
    delete names[id]
    set({ itemXml: { ...itemXml, items, byId }, itemNames: names })
  },

  applyServerFlags: () => {
    const { project, itemXml } = get()
    if (!project || !itemXml) {
      get().notify('Abre un items.xml primero', 'error')
      return
    }
    const changes: Array<{ id: number; before: ThingType; after: ThingType }> = []
    for (const thing of project.list('item')) {
      const entry = itemXml.byId.get(thing.id)
      if (!entry) continue
      const type = (itemAttribute(entry, 'type') ?? '').toLowerCase()
      const before = structuredClone(thing)
      const next = structuredClone(thing)
      const flags = next.flags as Record<string, unknown>
      const set = (key: keyof ThingFlags, value: unknown) => {
        if (value === undefined || value === false) delete flags[key]
        else flags[key] = value
      }
      if (type === 'ground') set('ground', Number(itemAttribute(entry, 'speed') ?? 100))
      if (type === 'container') set('container', true)
      if (type === 'fluidcontainer') set('fluidContainer', true)
      if (type === 'rune') set('multiUse', true)
      if (type === 'teleport') set('multiUse', true)
      if (type === 'magicfield') set('animateAlways', Number(itemAttribute(entry, 'duration') ?? 0) > 0 || undefined)
      if (type === 'writeable') set('writable', Number(itemAttribute(entry, 'maxTextLen') ?? 0) || 255)
      if (type === 'writeableonce') set('writableOnce', Number(itemAttribute(entry, 'maxTextLen') ?? 0) || 255)
      if (itemAttribute(entry, 'blockSolid') === '1') set('unpassable', true)
      if (itemAttribute(entry, 'blockProjectile') === '1') set('blockMissile', true)
      if (itemAttribute(entry, 'blockPathfind') === '1') set('blockPathfind', true)
      if (itemAttribute(entry, 'allowPickupable') === '1') set('pickupable', true)
      if (itemAttribute(entry, 'floorchange') !== undefined) set('floorChange', true)
      if (itemAttribute(entry, 'charges') !== undefined) set('chargeable', true)
      if (itemAttribute(entry, 'rotateTo') !== undefined) set('rotatable', true)
      if (JSON.stringify(before) === JSON.stringify(next)) continue
      project.replace(next)
      changes.push({ id: thing.id, before, after: next })
    }
    if (!changes.length) {
      get().notify('No hay flags nuevos que importar del servidor')
      return
    }
    const undo = () => {
      for (const change of changes) project.replace(structuredClone(change.before))
      get().bump()
    }
    const redo = () => {
      for (const change of changes) project.replace(structuredClone(change.after))
      get().bump()
    }
    set({ history: [...get().history, { label: 'Importar flags del servidor', undo, redo }].slice(-200), future: [], dirty: true })
    get().bump()
    get().notify(`${changes.length} items actualizados desde items.xml`, 'success')
  }
}))
