/** Tibia 11+ sprite sheet catalog and pixel access. */
import { decodePng, encodePng } from '../core/image/png.ts'
import { decodeBmp, encodeBmp } from './bmp.ts'
import { decodeCipLzma, encodeCipLzma } from './lzma-codec.ts'

export const SHEET_SIZE = 384

/** Tile layouts for `spritetype` 0..35 (see OTClient SpriteSheet::getSpriteSize). */
export const SHEET_LAYOUTS: ReadonlyArray<{ width: number; height: number }> = [
  { width: 32, height: 32 },
  { width: 32, height: 64 },
  { width: 64, height: 32 },
  { width: 64, height: 64 },
  { width: 32, height: 96 },
  { width: 32, height: 128 },
  { width: 32, height: 192 },
  { width: 32, height: 384 },
  { width: 64, height: 96 },
  { width: 64, height: 128 },
  { width: 64, height: 192 },
  { width: 64, height: 384 },
  { width: 96, height: 32 },
  { width: 96, height: 64 },
  { width: 96, height: 96 },
  { width: 96, height: 128 },
  { width: 96, height: 192 },
  { width: 96, height: 384 },
  { width: 128, height: 32 },
  { width: 128, height: 64 },
  { width: 128, height: 96 },
  { width: 128, height: 128 },
  { width: 128, height: 192 },
  { width: 128, height: 384 },
  { width: 192, height: 32 },
  { width: 192, height: 64 },
  { width: 192, height: 96 },
  { width: 192, height: 128 },
  { width: 192, height: 192 },
  { width: 192, height: 384 },
  { width: 384, height: 32 },
  { width: 384, height: 64 },
  { width: 384, height: 96 },
  { width: 384, height: 128 },
  { width: 384, height: 192 },
  { width: 384, height: 384 },
]

export interface CatalogEntry {
  type: string
  file: string
  spritetype?: number
  firstspriteid?: number
  lastspriteid?: number
  area?: number
}

export interface SheetEntry {
  file: string
  layout: number
  firstId: number
  lastId: number
}

export interface Catalog {
  raw: CatalogEntry[]
  appearancesFile?: string
  sheets: SheetEntry[]
}

export function parseCatalog(text: string | Uint8Array): Catalog {
  const json = typeof text === 'string' ? text : new TextDecoder().decode(text)
  const raw = JSON.parse(json) as CatalogEntry[]
  if (!Array.isArray(raw)) throw new Error('catalog-content.json is not an array')
  const sheets: SheetEntry[] = []
  let appearancesFile: string | undefined
  for (const entry of raw) {
    if (entry.type === 'appearances') appearancesFile = entry.file
    else if (entry.type === 'sprite') {
      const layout = Math.max(0, Math.min(SHEET_LAYOUTS.length - 1, entry.spritetype ?? 0))
      const firstId = entry.firstspriteid ?? 0
      const lastId = entry.lastspriteid ?? firstId
      sheets.push({ file: entry.file, layout, firstId, lastId })
    }
  }
  sheets.sort((a, b) => a.firstId - b.firstId)
  return { raw, appearancesFile, sheets }
}

export function sheetTileSize(layout: number): { width: number; height: number } {
  return SHEET_LAYOUTS[layout] ?? SHEET_LAYOUTS[0]
}

export function sheetColumns(layout: number): number {
  return Math.floor(SHEET_SIZE / sheetTileSize(layout).width)
}

export function sheetRows(layout: number): number {
  return Math.floor(SHEET_SIZE / sheetTileSize(layout).height)
}

export function sheetCapacity(layout: number): number {
  return sheetColumns(layout) * sheetRows(layout)
}

/** Decode any supported sheet file (`.bmp.lzma`, `.bmp` or `.png`) to 384x384 RGBA. */
export function decodeSheet(bytes: Uint8Array): Uint8Array {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const image = decodePng(bytes)
    if (image.width !== SHEET_SIZE || image.height !== SHEET_SIZE) {
      throw new Error(`Sprite sheet is ${image.width}x${image.height}, expected ${SHEET_SIZE}x${SHEET_SIZE}`)
    }
    return image.data
  }
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    const image = decodeBmp(bytes)
    if (image.width !== SHEET_SIZE || image.height !== SHEET_SIZE) {
      throw new Error(`Sprite sheet is ${image.width}x${image.height}, expected ${SHEET_SIZE}x${SHEET_SIZE}`)
    }
    return image.data
  }
  const bmp = decodeCipLzma(bytes)
  const image = decodeBmp(bmp)
  if (image.width !== SHEET_SIZE || image.height !== SHEET_SIZE) {
    throw new Error(`Sprite sheet is ${image.width}x${image.height}, expected ${SHEET_SIZE}x${SHEET_SIZE}`)
  }
  return image.data
}

/** Encode 384x384 RGBA as a `.bmp.lzma` sheet. */
export function encodeSheet(pixels: Uint8Array): Uint8Array {
  if (pixels.length !== SHEET_SIZE * SHEET_SIZE * 4) throw new Error('A sprite sheet must be 384x384 RGBA')
  return encodeCipLzma(encodeBmp({ width: SHEET_SIZE, height: SHEET_SIZE, data: pixels }))
}

/** Copy a 32x32 sub-tile of a composed tile from a 384x384 sheet. */
export function readSubTile(
  pixels: Uint8Array,
  layout: number,
  index: number,
  subW: number,
  subH: number,
  out?: Uint8Array,
): Uint8Array {
  const { width, height } = sheetTileSize(layout)
  const cols = sheetColumns(layout)
  const x0 = (index % cols) * width + (width / 32 - 1 - subW) * 32
  const y0 = Math.floor(index / cols) * height + (height / 32 - 1 - subH) * 32
  const target = out ?? new Uint8Array(32 * 32 * 4)
  target.fill(0)
  for (let y = 0; y < 32; y++) {
    const sy = Math.min(SHEET_SIZE - 1, y0 + y)
    for (let x = 0; x < 32; x++) {
      const sx = Math.min(SHEET_SIZE - 1, x0 + x)
      const s = (sy * SHEET_SIZE + sx) * 4
      const d = (y * 32 + x) * 4
      target[d] = pixels[s]
      target[d + 1] = pixels[s + 1]
      target[d + 2] = pixels[s + 2]
      target[d + 3] = pixels[s + 3]
    }
  }
  return target
}

/** Copy a tile from a 384x384 sheet into a 32x32 sprite (nearest resize if the tile is bigger). */
export function readTile(
  pixels: Uint8Array,
  layout: number,
  index: number,
  out?: Uint8Array,
): Uint8Array {
  const { width, height } = sheetTileSize(layout)
  const cols = sheetColumns(layout)
  const x0 = (index % cols) * width
  const y0 = Math.floor(index / cols) * height
  const target = out ?? new Uint8Array(32 * 32 * 4)
  target.fill(0)
  for (let y = 0; y < 32; y++) {
    const sy = y0 + Math.min(height - 1, Math.floor((y / 32) * height))
    for (let x = 0; x < 32; x++) {
      const sx = x0 + Math.min(width - 1, Math.floor((x / 32) * width))
      const s = (sy * SHEET_SIZE + sx) * 4
      const d = (y * 32 + x) * 4
      target[d] = pixels[s]
      target[d + 1] = pixels[s + 1]
      target[d + 2] = pixels[s + 2]
      target[d + 3] = pixels[s + 3]
    }
  }
  return target
}

/** Write a 32x32 sprite into a tile of a 384x384 sheet (nearest resize if the tile is bigger). */
export function writeTile(pixels: Uint8Array, layout: number, index: number, sprite: Uint8Array): void {
  const { width, height } = sheetTileSize(layout)
  const cols = sheetColumns(layout)
  const x0 = (index % cols) * width
  const y0 = Math.floor(index / cols) * height
  for (let y = 0; y < height; y++) {
    const sy = Math.min(31, Math.floor((y / height) * 32))
    for (let x = 0; x < width; x++) {
      const sx = Math.min(31, Math.floor((x / width) * 32))
      const s = (sy * 32 + sx) * 4
      const d = ((y0 + y) * SHEET_SIZE + (x0 + x)) * 4
      pixels[d] = sprite[s]
      pixels[d + 1] = sprite[s + 1]
      pixels[d + 2] = sprite[s + 2]
      pixels[d + 3] = sprite[s + 3]
    }
  }
}

/** Build a full sheet from a tile getter. */
export function buildSheetPixels(layout: number, count: number, getSprite: (index: number) => Uint8Array): Uint8Array {
  const pixels = new Uint8Array(SHEET_SIZE * SHEET_SIZE * 4)
  const capacity = sheetCapacity(layout)
  for (let i = 0; i < Math.min(count, capacity); i++) writeTile(pixels, layout, i, getSprite(i))
  return pixels
}

export { encodePng, decodePng }
