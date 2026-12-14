import { useEffect, useRef } from 'react'
import type { ThingType } from '@shared/tibia/core/index.ts'
import { renderThing } from '@shared/tibia/core/index.ts'
import { useAppStore } from '../store/useAppStore'
import { imageToCanvas } from '../lib/image'

/** Draw a 32x32 sprite into a small canvas. */
export function SpriteThumb({ id }: { id: number }) {
  const project = useAppStore((s) => s.project)
  const revision = useAppStore((s) => s.revision)
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !project) return
    const pixels = project.spr.getPixels(id)
    canvas.width = 32
    canvas.height = 32
    const ctx = canvas.getContext('2d')!
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), 32, 32), 0, 0)
  }, [project, id, revision])

  return <canvas ref={ref} className="pixel-img size-full object-contain" />
}

/** Render a whole thing (item/outfit/effect) into a canvas. */
export function ThingThumb({ thing, maxSize = 52 }: { thing: ThingType; maxSize?: number }) {
  const project = useAppStore((s) => s.project)
  const revision = useAppStore((s) => s.revision)
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !project) return
    try {
      const group = thing.groups[0]
      const image = renderThing(thing, project.spr, { group: 0, layer: group?.layers > 1 ? 0 : 0 })
      const scale = Math.max(1, Math.min(4, Math.floor(maxSize / Math.max(image.width, image.height))))
      const source = imageToCanvas(image, Math.max(1, scale))
      canvas.width = source.width
      canvas.height = source.height
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingEnabled = false
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(source, 0, 0)
    } catch {
      /* ignore broken things */
    }
  }, [project, thing, revision, maxSize])

  return <canvas ref={ref} className="pixel-img max-h-full max-w-full object-contain" />
}
