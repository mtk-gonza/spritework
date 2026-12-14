/** Minimal BMP reader/writer for Tibia sprite sheets (32/24 bpp, bottom-up). */

export interface RgbaImageData {
  width: number
  height: number
  data: Uint8Array
}

function u16(dv: DataView, offset: number): number {
  return dv.getUint16(offset, true)
}
function u32(dv: DataView, offset: number): number {
  return dv.getUint32(offset, true)
}
function i32(dv: DataView, offset: number): number {
  return dv.getInt32(offset, true)
}

/**
 * Decode a BMP into top-down RGBA. Pixels using the magenta color key and pixels
 * with alpha 0 become fully transparent.
 */
export function decodeBmp(bytes: Uint8Array): RgbaImageData {
  if (bytes.length < 54 || bytes[0] !== 0x42 || bytes[1] !== 0x4d) throw new Error('Not a BMP file')
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const dataOffset = u32(dv, 10)
  const width = i32(dv, 18)
  const rawHeight = i32(dv, 22)
  const bpp = u16(dv, 28)
  const compression = u32(dv, 30)
  if (width <= 0 || rawHeight === 0) throw new Error('Invalid BMP dimensions')
  if (compression !== 0 && compression !== 3) throw new Error(`Unsupported BMP compression ${compression}`)
  const height = Math.abs(rawHeight)
  const topDown = rawHeight < 0
  if (bpp !== 32 && bpp !== 24) throw new Error(`Unsupported BMP depth ${bpp}`)
  const channels = bpp / 8
  const rowSize = Math.ceil((width * channels) / 4) * 4
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const sourceRow = topDown ? y : height - 1 - y
    const row = dataOffset + sourceRow * rowSize
    if (row + width * channels > bytes.length) throw new Error('Truncated BMP pixel data')
    for (let x = 0; x < width; x++) {
      const p = row + x * channels
      const b = bytes[p]
      const g = bytes[p + 1]
      const r = bytes[p + 2]
      const a = channels === 4 ? bytes[p + 3] : 0xff
      const o = (y * width + x) * 4
      const magenta = r === 0xff && g === 0x00 && b === 0xff
      const transparent = magenta || a === 0
      data[o] = r
      data[o + 1] = g
      data[o + 2] = b
      data[o + 3] = transparent ? 0 : a
    }
  }
  return { width, height, data }
}

/**
 * Encode top-down RGBA into a 32-bit BMP (BITMAPV4HEADER, bottom-up, BGR order).
 * Fully transparent pixels are written as magenta, which is the client's color key.
 */
export function encodeBmp(image: RgbaImageData): Uint8Array {
  const { width, height, data } = image
  const rowSize = width * 4
  const pixelBytes = rowSize * height
  const headerSize = 14 + 108
  const out = new Uint8Array(headerSize + pixelBytes)
  const dv = new DataView(out.buffer)
  out[0] = 0x42
  out[1] = 0x4d
  dv.setUint32(2, out.length, true)
  dv.setUint32(10, headerSize, true)
  dv.setUint32(14, 108, true)
  dv.setInt32(18, width, true)
  dv.setInt32(22, height, true)
  dv.setUint16(26, 1, true)
  dv.setUint16(28, 32, true)
  dv.setUint32(30, 3, true) // BI_BITFIELDS
  dv.setUint32(34, pixelBytes, true)
  dv.setUint32(38, 2835, true)
  dv.setUint32(42, 2835, true)
  dv.setUint32(54, 0x00ff0000, true)
  dv.setUint32(58, 0x0000ff00, true)
  dv.setUint32(62, 0x000000ff, true)
  dv.setUint32(66, 0xff000000, true)
  dv.setUint32(70, 0x73524742, true) // 'sRGB'
  for (let y = 0; y < height; y++) {
    const sourceRow = height - 1 - y
    for (let x = 0; x < width; x++) {
      const s = (sourceRow * width + x) * 4
      const d = headerSize + y * rowSize + x * 4
      const alpha = data[s + 3]
      if (alpha === 0) {
        out[d] = 0xff // B
        out[d + 1] = 0x00 // G
        out[d + 2] = 0xff // R
        out[d + 3] = 0x00
      } else {
        out[d] = data[s + 2]
        out[d + 1] = data[s + 1]
        out[d + 2] = data[s]
        out[d + 3] = alpha
      }
    }
  }
  return out
}
