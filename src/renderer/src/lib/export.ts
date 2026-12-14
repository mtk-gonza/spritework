import { strToU8, zipSync } from 'fflate'
import { GIFEncoder, applyPalette, quantize } from 'gifenc'
import UPNG from 'upng-js'
import {
  encodePng,
  renderSheet,
  renderThing,
  type Project,
  type RgbaImage,
  type ThingCategory,
  type ThingType
} from '@shared/tibia/core/index.ts'

export interface AnimationFrame {
  image: RgbaImage
  delay: number
}

/** Milliseconds per frame from the thing's animation data. */
export function frameDelays(thing: ThingType, groupIndex = 0): number[] {
  const group = thing.groups[groupIndex]
  const fallback = 300
  if (!group?.animation?.durations?.length) return Array.from({ length: Math.max(1, group?.frames ?? 1) }, () => fallback)
  return group.animation.durations.map((d) => Math.max(20, Math.round((d.min + d.max) / 2)))
}

/** Render every frame of a thing (one direction/pattern) for animation export. */
export function animationFrames(thing: ThingType, project: Project, opts: { scale?: number; patternX?: number } = {}): AnimationFrame[] {
  const group = thing.groups[0]
  const delays = frameDelays(thing)
  const frames: AnimationFrame[] = []
  const scale = Math.max(1, Math.min(8, opts.scale ?? 1))
  for (let frame = 0; frame < Math.max(1, group?.frames ?? 1); frame++) {
    const image = renderFrameScaled(thing, project, frame, opts.patternX ?? 0, scale)
    frames.push({ image, delay: delays[frame] ?? 300 })
  }
  return frames
}

function renderFrameScaled(thing: ThingType, project: Project, frame: number, patternX: number, scale: number): RgbaImage {
  const raw = renderThing(thing, project.spr, { frame, patternX })
  if (scale === 1) return raw
  const out: RgbaImage = { width: raw.width * scale, height: raw.height * scale, data: new Uint8Array(raw.width * scale * raw.height * scale * 4) }
  for (let y = 0; y < out.height; y++)
    for (let x = 0; x < out.width; x++) {
      const sx = Math.floor(x / scale)
      const sy = Math.floor(y / scale)
      const si = (sy * raw.width + sx) * 4
      out.data.set(raw.data.subarray(si, si + 4), (y * out.width + x) * 4)
    }
  return out
}

/** Encode frames as an animated GIF (1-bit transparency). */
export function encodeGif(frames: AnimationFrame[]): Uint8Array {
  const gif = GIFEncoder()
  for (const frame of frames) {
    const { data, width, height } = frame.image
    const palette = quantize(data, 255, { format: 'rgba4444', oneBitAlpha: true })
    let transparentIndex = palette.findIndex((color) => (color[3] ?? 255) === 0)
    if (transparentIndex < 0) {
      palette.push([0, 0, 0, 0])
      transparentIndex = palette.length - 1
    }
    const index = applyPalette(data, palette, 'rgba4444')
    gif.writeFrame(index, width, height, {
      palette,
      transparent: true,
      transparentIndex,
      delay: frame.delay,
      repeat: 0
    })
  }
  gif.finish()
  return gif.bytes()
}

/** Encode frames as an APNG. */
export function encodeApng(frames: AnimationFrame[]): Uint8Array {
  if (!frames.length) throw new Error('No hay frames para exportar')
  const { width, height } = frames[0].image
  const buffers = frames.map((frame) => {
    const copy = new Uint8Array(frame.image.data.length)
    copy.set(frame.image.data)
    return copy.buffer
  })
  const encoded = UPNG.encode(buffers, width, height, 0, frames.map((f) => Math.max(1, Math.round(f.delay))))
  return new Uint8Array(encoded)
}

export interface SheetZipOptions {
  /** Include the compiled Tibia.dat / Tibia.spr. */
  includeClient?: boolean
  /** Include one PNG per non-empty sprite. */
  includeSprites?: boolean
  /** Max items exported per category (0 = all). */
  limitPerCategory?: number
  onProgress?: (done: number, total: number) => void
}

export interface ClientZipResult {
  data: Uint8Array
  files: number
}

/** Build a .zip with the client files, sprite sheet per thing and/or every sprite as PNG. */
export function buildClientZip(project: Project, options: SheetZipOptions = {}): ClientZipResult {
  const files: Record<string, Uint8Array> = {}
  let count = 0
  const { includeClient = true, includeSprites = true, limitPerCategory = 0 } = options
  if (includeClient) {
    const compiled = project.compile()
    files['Tibia.dat'] = compiled.dat
    const total = compiled.spr.reduce((sum, part) => sum + part.byteLength, 0)
    const spr = new Uint8Array(total)
    let offset = 0
    for (const part of compiled.spr) {
      spr.set(part, offset)
      offset += part.byteLength
    }
    files['Tibia.spr'] = spr
    count += 2
  }
  const categories: ThingCategory[] = ['item', 'outfit', 'effect', 'missile']
  let done = 0
  const things = categories.reduce((sum, c) => sum + project.list(c).length, 0)
  for (const category of categories) {
    const list = project.list(category)
    const limit = limitPerCategory ? Math.min(limitPerCategory, list.length) : list.length
    for (let i = 0; i < limit; i++) {
      const thing = list[i]
      if (!thing.groups.some((g) => g.sprites.some(Boolean))) continue
      const sheet = renderSheet(thing, project.spr, 0)
      files[`${category}s/${thing.id}.png`] = encodePng(sheet, 3)
      count++
      done++
      if (done % 100 === 0) options.onProgress?.(done, things)
    }
  }
  if (includeSprites) {
    for (let id = 1; id <= project.spr.count; id++) {
      if (project.spr.isEmpty(id)) continue
      files[`sprites/${id}.png`] = encodePng({ width: 32, height: 32, data: project.spr.getPixels(id) }, 3)
      count++
      if (id % 500 === 0) options.onProgress?.(id, project.spr.count)
    }
  }
  files['manifest.json'] = strToU8(
    JSON.stringify(
      {
        editor: 'Spritework Desktop',
        version: project.label,
        protocol: project.version,
        datSignature: project.dat.signature,
        sprSignature: project.spr.signature,
        counts: project.counts(),
        sprites: project.spr.count,
        exportedAt: new Date().toISOString()
      },
      null,
      2
    )
  )
  count++
  const zipped = zipSync(files, { level: 1 })
  return { data: zipped, files: count }
}

/** Build a zip containing one sheet per animated thing. */
export function buildAnimationSheetsZip(project: Project, category: ThingCategory): ClientZipResult {
  const files: Record<string, Uint8Array> = {}
  let count = 0
  for (const thing of project.list(category)) {
    if (!thing.groups.some((g) => g.sprites.some(Boolean))) continue
    const sheet = renderSheet(thing, project.spr, 0)
    files[`${category}-${thing.id}.png`] = encodePng(sheet, 3)
    count++
  }
  files['manifest.json'] = strToU8(JSON.stringify({ editor: 'Spritework Desktop', category, count }, null, 2))
  return { data: zipSync(files, { level: 1 }), files: count }
}
