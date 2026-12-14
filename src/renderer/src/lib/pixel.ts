/** Pixel-level drawing helpers for the 32×32 sprite editor. */

export const SIZE = 32
export const PIXELS = SIZE * SIZE
export const BYTES = PIXELS * 4

export type Rgba = [number, number, number, number]

export function blankPixels(): Uint8Array {
  return new Uint8Array(BYTES)
}

export function clonePixels(pixels: Uint8Array): Uint8Array {
  return pixels.slice()
}

export function getPixel(pixels: Uint8Array, x: number, y: number): Rgba {
  const i = (y * SIZE + x) * 4
  return [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]]
}

export function setPixel(pixels: Uint8Array, x: number, y: number, rgba: Rgba): void {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return
  const i = (y * SIZE + x) * 4
  pixels[i] = rgba[0]
  pixels[i + 1] = rgba[1]
  pixels[i + 2] = rgba[2]
  pixels[i + 3] = rgba[3]
}

export function isInside(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < SIZE && y < SIZE
}

export function drawLine(pixels: Uint8Array, from: { x: number; y: number }, to: { x: number; y: number }, rgba: Rgba, brush = 1): void {
  let x0 = from.x
  let y0 = from.y
  const dx = Math.abs(to.x - x0)
  const dy = Math.abs(to.y - y0)
  const sx = x0 < to.x ? 1 : -1
  const sy = y0 < to.y ? 1 : -1
  let err = dx - dy
  for (;;) {
    stamp(pixels, x0, y0, rgba, brush)
    if (x0 === to.x && y0 === to.y) break
    const e2 = 2 * err
    if (e2 > -dy) {
      err -= dy
      x0 += sx
    }
    if (e2 < dx) {
      err += dx
      y0 += sy
    }
  }
}

export function stamp(pixels: Uint8Array, cx: number, cy: number, rgba: Rgba, brush = 1): void {
  if (brush <= 1) {
    setPixel(pixels, cx, cy, rgba)
    return
  }
  const half = Math.floor(brush / 2)
  for (let y = cy - half; y <= cy + half; y++)
    for (let x = cx - half; x <= cx + half; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= half * half + half) setPixel(pixels, x, y, rgba)
    }
}

export function drawRect(
  pixels: Uint8Array,
  a: { x: number; y: number },
  b: { x: number; y: number },
  rgba: Rgba,
  filled: boolean,
  brush = 1
): void {
  const x0 = Math.min(a.x, b.x)
  const x1 = Math.max(a.x, b.x)
  const y0 = Math.min(a.y, b.y)
  const y1 = Math.max(a.y, b.y)
  if (filled) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) stamp(pixels, x, y, rgba, brush)
    return
  }
  drawLine(pixels, { x: x0, y: y0 }, { x: x1, y: y0 }, rgba, brush)
  drawLine(pixels, { x: x1, y: y0 }, { x: x1, y: y1 }, rgba, brush)
  drawLine(pixels, { x: x1, y: y1 }, { x: x0, y: y1 }, rgba, brush)
  drawLine(pixels, { x: x0, y: y1 }, { x: x0, y: y0 }, rgba, brush)
}

export function drawEllipse(
  pixels: Uint8Array,
  a: { x: number; y: number },
  b: { x: number; y: number },
  rgba: Rgba,
  filled: boolean,
  brush = 1
): void {
  const x0 = Math.min(a.x, b.x)
  const x1 = Math.max(a.x, b.x)
  const y0 = Math.min(a.y, b.y)
  const y1 = Math.max(a.y, b.y)
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const rx = Math.max(0.5, (x1 - x0) / 2)
  const ry = Math.max(0.5, (y1 - y0) / 2)
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
      if (filled ? d <= 1 : Math.abs(d - 1) < 0.28) stamp(pixels, x, y, rgba, brush)
    }
}

export function floodFill(pixels: Uint8Array, x: number, y: number, rgba: Rgba, tolerance = 0): void {
  if (!isInside(x, y)) return
  const start = getPixel(pixels, x, y)
  const same = (p: Rgba) =>
    Math.abs(p[0] - start[0]) <= tolerance &&
    Math.abs(p[1] - start[1]) <= tolerance &&
    Math.abs(p[2] - start[2]) <= tolerance &&
    Math.abs(p[3] - start[3]) <= tolerance
  if (same(rgba)) return
  const seen = new Uint8Array(PIXELS)
  const stack: number[] = [y * SIZE + x]
  while (stack.length) {
    const index = stack.pop()!
    if (seen[index]) continue
    seen[index] = 1
    const px = index % SIZE
    const py = (index / SIZE) | 0
    const current = getPixel(pixels, px, py)
    if (!same(current)) continue
    setPixel(pixels, px, py, rgba)
    if (px > 0) stack.push(index - 1)
    if (px < SIZE - 1) stack.push(index + 1)
    if (py > 0) stack.push(index - SIZE)
    if (py < SIZE - 1) stack.push(index + SIZE)
  }
}

/** Replace one exact color everywhere. Alpha 0 matches transparent pixels. */
export function replaceColor(pixels: Uint8Array, from: Rgba, to: Rgba, tolerance = 0): number {
  let changed = 0
  for (let i = 0; i < BYTES; i += 4) {
    if (
      Math.abs(pixels[i] - from[0]) <= tolerance &&
      Math.abs(pixels[i + 1] - from[1]) <= tolerance &&
      Math.abs(pixels[i + 2] - from[2]) <= tolerance &&
      Math.abs(pixels[i + 3] - from[3]) <= tolerance
    ) {
      pixels[i] = to[0]
      pixels[i + 1] = to[1]
      pixels[i + 2] = to[2]
      pixels[i + 3] = to[3]
      changed++
    }
  }
  return changed
}

/** Add an outline around opaque pixels. */
export function outline(pixels: Uint8Array, rgba: Rgba, diagonal = false): void {
  const source = pixels.slice()
  const solid = (x: number, y: number) => isInside(x, y) && source[(y * SIZE + x) * 4 + 3] > 0
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      if (source[(y * SIZE + x) * 4 + 3] > 0) continue
      const near =
        solid(x - 1, y) ||
        solid(x + 1, y) ||
        solid(x, y - 1) ||
        solid(x, y + 1) ||
        (diagonal && (solid(x - 1, y - 1) || solid(x + 1, y - 1) || solid(x - 1, y + 1) || solid(x + 1, y + 1)))
      if (near) setPixel(pixels, x, y, rgba)
    }
}

/** Lighten (amount > 0) or darken (amount < 0) every visible pixel. */
export function shade(pixels: Uint8Array, amount: number): void {
  const factor = 1 + amount / 100
  for (let i = 0; i < BYTES; i += 4) {
    if (!pixels[i + 3]) continue
    pixels[i] = Math.max(0, Math.min(255, Math.round(pixels[i] * factor)))
    pixels[i + 1] = Math.max(0, Math.min(255, Math.round(pixels[i + 1] * factor)))
    pixels[i + 2] = Math.max(0, Math.min(255, Math.round(pixels[i + 2] * factor)))
  }
}

/** Ordered 4×4 Bayer dither of the alpha channel or a color wash. */
export function dither(pixels: Uint8Array, rgba: Rgba, strength = 50): void {
  const threshold = Math.max(1, Math.min(15, Math.round((strength / 100) * 16)))
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const bayer = BAYER_4[(y & 3) * 4 + (x & 3)]
      if (bayer <= threshold) setPixel(pixels, x, y, rgba)
    }
}

export const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

export function flipHorizontal(pixels: Uint8Array): Uint8Array {
  const out = new Uint8Array(BYTES)
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const src = (y * SIZE + (SIZE - 1 - x)) * 4
      const dst = (y * SIZE + x) * 4
      out.set(pixels.subarray(src, src + 4), dst)
    }
  return out
}

export function flipVertical(pixels: Uint8Array): Uint8Array {
  const out = new Uint8Array(BYTES)
  for (let y = 0; y < SIZE; y++) {
    const srcRow = SIZE - 1 - y
    out.set(pixels.subarray(srcRow * SIZE * 4, srcRow * SIZE * 4 + SIZE * 4), y * SIZE * 4)
  }
  return out
}

export function rotate90(pixels: Uint8Array): Uint8Array {
  const out = new Uint8Array(BYTES)
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const src = (y * SIZE + x) * 4
      const dst = (x * SIZE + (SIZE - 1 - y)) * 4
      out.set(pixels.subarray(src, src + 4), dst)
    }
  return out
}

/** Shift pixels, optionally wrapping around the edges. */
export function shift(pixels: Uint8Array, dx: number, dy: number, wrap = false): Uint8Array {
  const out = new Uint8Array(BYTES)
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const sx = wrap ? (((x - dx) % SIZE) + SIZE) % SIZE : x - dx
      const sy = wrap ? (((y - dy) % SIZE) + SIZE) % SIZE : y - dy
      if (!isInside(sx, sy)) continue
      const src = (sy * SIZE + sx) * 4
      out.set(pixels.subarray(src, src + 4), (y * SIZE + x) * 4)
    }
  return out
}

/** Crop to the bottom-right square of `size` pixels (Tibia's anchor). */
export function keepBottomRight(pixels: Uint8Array, size = 16): Uint8Array {
  const out = new Uint8Array(BYTES)
  const start = SIZE - size
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const src = ((start + y) * SIZE + start + x) * 4
      out.set(pixels.subarray(src, src + 4), (y * SIZE + x) * 4)
    }
  return out
}

export interface PixelRect {
  x: number
  y: number
  width: number
  height: number
}

export function alphaBounds(pixels: Uint8Array): PixelRect | null {
  let minX = SIZE
  let minY = SIZE
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      if (pixels[(y * SIZE + x) * 4 + 3] === 0) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  if (maxX < 0) return null
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

export function visiblePixels(pixels: Uint8Array): number {
  let n = 0
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) n++
  return n
}

/** Most frequent colors, brightest first. */
export function paletteOf(pixels: Uint8Array, max = 24): Array<{ hex: string; count: number; rgba: Rgba }> {
  const map = new Map<string, { count: number; rgba: Rgba }>()
  for (let i = 0; i < BYTES; i += 4) {
    if (!pixels[i + 3]) continue
    const rgba: Rgba = [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]]
    const hex = rgbToHex(rgba)
    const entry = map.get(hex)
    if (entry) entry.count++
    else map.set(hex, { count: 1, rgba })
  }
  return [...map.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, max)
    .map(([hex, v]) => ({ hex, ...v }))
}

export function rgbToHex([r, g, b]: Rgba | number[]): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [Number.parseInt(h.slice(0, 2), 16), Number.parseInt(h.slice(2, 4), 16), Number.parseInt(h.slice(4, 6), 16)]
}

export function hexToRgba(hex: string, alpha = 255): Rgba {
  return [...hexToRgb(hex), alpha]
}

export interface Hsl {
  h: number
  s: number
  l: number
}

export function rgbToHsl(r: number, g: number, b: number): Hsl {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return { h: h * 60, s, l }
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0
  let g = 0
  let b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
}

export function adjustHsl(rgba: Rgba, hue: number, saturation: number, lightness: number): Rgba {
  const { h, s, l } = rgbToHsl(rgba[0], rgba[1], rgba[2])
  const rgb = hslToRgb(h + hue, Math.max(0, Math.min(1, s * saturation)), Math.max(0, Math.min(1, l + lightness)))
  return [rgb[0], rgb[1], rgb[2], rgba[3]]
}

export function colorDistance(a: Rgba, b: Rgba): number {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(a[3] - b[3]) * 2
}

/** Scale a 32×32 sprite to any square size with nearest neighbour. */
export function resizeNearest(pixels: Uint8Array, size: number, from = SIZE): Uint8Array {
  const out = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sx = Math.min(from - 1, Math.floor((x / size) * from))
      const sy = Math.min(from - 1, Math.floor((y / size) * from))
      const src = (sy * from + sx) * 4
      out.set(pixels.subarray(src, src + 4), (y * size + x) * 4)
    }
  return out
}
