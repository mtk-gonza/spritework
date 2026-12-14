import type { RgbaImage } from '@shared/tibia/core/index.ts'
import { createImage } from '@shared/tibia/core/index.ts'

/** Draw an RGBA bitmap into a canvas (nearest neighbour by default, for pixel art). */
export function imageToCanvas(img: RgbaImage, scale = 1, smooth = false): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = img.width * scale
  canvas.height = img.height * scale
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = smooth
  const source = document.createElement('canvas')
  source.width = img.width
  source.height = img.height
  const sctx = source.getContext('2d')!
  const data = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height)
  sctx.putImageData(data, 0, 0)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error('No se pudo generar el PNG'))
      blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)), reject)
    }, 'image/png')
  })
}

export async function decodeImageFile(data: Uint8Array): Promise<RgbaImage> {
  const blob = new Blob([data as unknown as BlobPart], { type: 'application/octet-stream' })
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  bitmap.close()
  return { width: canvas.width, height: canvas.height, data: new Uint8Array(pixels.data.buffer) }
}

/** Convert a tool-edited RGBA buffer (32x32 or larger) to a data URL preview. */
export function rgbaToDataUrl(rgba: Uint8Array, width: number, height: number, scale = 4): string {
  const canvas = imageToCanvas({ width, height, data: rgba }, scale)
  return canvas.toDataURL('image/png')
}

export function emptySprite(): Uint8Array {
  return new Uint8Array(32 * 32 * 4)
}

export function blankImage(width: number, height: number): RgbaImage {
  return createImage(width, height)
}
