// Generates build/icon.png (512x512) — the app logo, no external image deps.
// Usage: node scripts/make-icon.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import upng from 'upng-js'

const size = 512
const data = new Uint8Array(size * size * 4)

const put = (x, y, r, g, b, a = 255) => {
  if (x < 0 || y < 0 || x >= size || y >= size) return
  const i = (y * size + x) * 4
  const alpha = a / 255
  const sr = data[i], sg = data[i + 1], sb = data[i + 2], sa = data[i + 3] / 255
  const outA = alpha + sa * (1 - alpha)
  if (outA <= 0) return
  data[i] = Math.round((r * alpha + sr * sa * (1 - alpha)) / outA)
  data[i + 1] = Math.round((g * alpha + sg * sa * (1 - alpha)) / outA)
  data[i + 2] = Math.round((b * alpha + sb * sa * (1 - alpha)) / outA)
  data[i + 3] = Math.round(outA * 255)
}

const roundRect = (x0, y0, w, h, radius, color) => {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = Math.min(x, w - 1 - x)
      const dy = Math.min(y, h - 1 - y)
      if (dx < radius && dy < radius) {
        const d = Math.hypot(radius - dx, radius - dy)
        if (d > radius) continue
      }
      put(x0 + x, y0 + y, color[0], color[1], color[2], color[3] ?? 255)
    }
  }
}

// Fondo
roundRect(0, 0, size, size, 96, [12, 13, 20, 255])

// Cuatro baldosas con degradado (violeta -> fucsia -> ámbar)
const tiles = [
  { x: 76, y: 76, from: [139, 92, 246], to: [167, 139, 250], opacity: 1 },
  { x: 268, y: 76, from: [192, 38, 211], to: [232, 121, 249], opacity: 0.72 },
  { x: 76, y: 268, from: [217, 70, 239], to: [245, 158, 11], opacity: 0.72 },
  { x: 268, y: 268, from: [245, 158, 11], to: [251, 191, 36], opacity: 1 }
]
const tileSize = 168
for (const tile of tiles) {
  for (let y = 0; y < tileSize; y++) {
    const t = (x, y2) => (x + y2) / (tileSize * 2 - 2)
    for (let x = 0; x < tileSize; x++) {
      const k = t(x, y)
      const r = tile.from[0] + (tile.to[0] - tile.from[0]) * k
      const g = tile.from[1] + (tile.to[1] - tile.from[1]) * k
      const b = tile.from[2] + (tile.to[2] - tile.from[2]) * k
      const dx = Math.min(x, tileSize - 1 - x)
      const dy = Math.min(y, tileSize - 1 - y)
      const radius = 34
      if (dx < radius && dy < radius && Math.hypot(radius - dx, radius - dy) > radius) continue
      put(tile.x + x, tile.y + y, r, g, b, Math.round(255 * tile.opacity))
    }
  }
}

// Brillo sutil superior
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const edge = Math.min(x, y, size - 1 - x, size - 1 - y)
    if (edge < 2) put(x, y, 255, 255, 255, 18)
  }
}

const png = upng.encode([data.buffer], size, size, 0)
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'build', 'icon.png')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, Buffer.from(png))
console.log('icon written', out, png.byteLength, 'bytes')
