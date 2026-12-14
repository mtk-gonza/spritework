import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Download,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Grid2x2,
  ImagePlus,
  PaintBucket,
  Pencil,
  Pipette,
  Redo2,
  RotateCw,
  Save,
  Trash2,
  Undo2
} from 'lucide-react'
import { SPRITE_SIZE } from '@shared/tibia/core/index.ts'
import { useAppStore } from '../store/useAppStore'
import { Badge, Button, IconButton, Modal } from './ui'
import { canvasToPng, decodeImageFile, imageToCanvas } from '../lib/image'
import { cn } from '../lib/utils'

type Tool = 'pencil' | 'eraser' | 'fill' | 'picker'

const PALETTE = [
  '#000000', '#ffffff', '#7c7c7c', '#c0c0c0', '#8b0000', '#ff0000', '#ff7f7f', '#7f3f00',
  '#ff7f00', '#ffbf7f', '#7f7f00', '#ffff00', '#ffff7f', '#007f00', '#00ff00', '#7fff7f',
  '#007f7f', '#00ffff', '#7fffff', '#00007f', '#0000ff', '#7f7fff', '#7f007f', '#ff00ff',
  '#ff7fff', '#4b2e1f', '#a0522d', '#d2b48c', '#1f3a2e', '#5d8a6a', '#f5deb3', '#8b5cf6'
]

function hexToRgba(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [Number.parseInt(h.slice(0, 2), 16), Number.parseInt(h.slice(2, 4), 16), Number.parseInt(h.slice(4, 6), 16)]
}

function rgbaToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

export function SpriteEditor() {
  const project = useAppStore((s) => s.project)
  const spriteId = useAppStore((s) => s.spriteEditorId)
  const close = useAppStore((s) => s.closeSpriteEditor)
  const setSpritePixels = useAppStore((s) => s.setSpritePixels)
  const notify = useAppStore((s) => s.notify)

  const [pixels, setPixels] = useState<Uint8Array>(() => new Uint8Array(SPRITE_SIZE * SPRITE_SIZE * 4))
  const [tool, setTool] = useState<Tool>('pencil')
  const [color, setColor] = useState('#ffcc00')
  const [zoom, setZoom] = useState(14)
  const [grid, setGrid] = useState(true)
  const [version, setVersion] = useState(0)
  const [history, setHistory] = useState<Uint8Array[]>([])
  const [future, setFuture] = useState<Uint8Array[]>([])
  const drawing = useRef(false)
  const last = useRef<{ x: number; y: number } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const strokeStart = useRef<Uint8Array | null>(null)
  const pixelsRef = useRef(pixels)
  pixelsRef.current = pixels

  const commit = useCallback((next: Uint8Array) => {
    pixelsRef.current = next
    setPixels(next)
    setVersion((v) => v + 1)
  }, [])

  useEffect(() => {
    if (!project || !spriteId) return
    const pixelsNow = project.spr.getPixels(spriteId).slice()
    setPixels(pixelsNow)
    setHistory([])
    setFuture([])
    setVersion((v) => v + 1)
  }, [project, spriteId])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const image = imageToCanvas({ width: SPRITE_SIZE, height: SPRITE_SIZE, data: pixels }, zoom)
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0)
    if (grid && zoom >= 8) {
      ctx.strokeStyle = 'rgba(255,255,255,0.055)'
      ctx.lineWidth = 1
      for (let i = 1; i < SPRITE_SIZE; i++) {
        ctx.beginPath()
        ctx.moveTo(i * zoom + 0.5, 0)
        ctx.lineTo(i * zoom + 0.5, canvas.height)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(0, i * zoom + 0.5)
        ctx.lineTo(canvas.width, i * zoom + 0.5)
        ctx.stroke()
      }
    }
  }, [pixels, zoom, grid, version])

  const pushPixels = useCallback(
    (next: Uint8Array) => {
      setHistory((h) => [...h, pixelsRef.current.slice()].slice(-80))
      setFuture([])
      commit(next)
    },
    [commit]
  )

  const setPixel = (data: Uint8Array, x: number, y: number, rgba: [number, number, number, number]) => {
    if (x < 0 || y < 0 || x >= SPRITE_SIZE || y >= SPRITE_SIZE) return
    const index = (y * SPRITE_SIZE + x) * 4
    data[index] = rgba[0]
    data[index + 1] = rgba[1]
    data[index + 2] = rgba[2]
    data[index + 3] = rgba[3]
  }

  const lineTo = (data: Uint8Array, from: { x: number; y: number }, to: { x: number; y: number }, rgba: [number, number, number, number]) => {
    let x0 = from.x
    let y0 = from.y
    const dx = Math.abs(to.x - x0)
    const dy = Math.abs(to.y - y0)
    const sx = x0 < to.x ? 1 : -1
    const sy = y0 < to.y ? 1 : -1
    let err = dx - dy
    for (;;) {
      setPixel(data, x0, y0, rgba)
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

  const floodFill = (data: Uint8Array, x: number, y: number, rgba: [number, number, number, number]) => {
    const target = data.slice((y * SPRITE_SIZE + x) * 4, (y * SPRITE_SIZE + x) * 4 + 4)
    if (target[0] === rgba[0] && target[1] === rgba[1] && target[2] === rgba[2] && target[3] === rgba[3]) return
    const stack: Array<[number, number]> = [[x, y]]
    while (stack.length) {
      const [cx, cy] = stack.pop()!
      if (cx < 0 || cy < 0 || cx >= SPRITE_SIZE || cy >= SPRITE_SIZE) continue
      const index = (cy * SPRITE_SIZE + cx) * 4
      if (
        data[index] !== target[0] ||
        data[index + 1] !== target[1] ||
        data[index + 2] !== target[2] ||
        data[index + 3] !== target[3]
      )
        continue
      data[index] = rgba[0]
      data[index + 1] = rgba[1]
      data[index + 2] = rgba[2]
      data[index + 3] = rgba[3]
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1])
    }
  }

  const pick = (x: number, y: number) => {
    const source = pixelsRef.current
    const index = (y * SPRITE_SIZE + x) * 4
    if (source[index + 3] === 0) return
    setColor(rgbaToHex(source[index], source[index + 1], source[index + 2]))
    setTool('pencil')
  }

  const pointerPosition = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      x: Math.floor(((e.clientX - rect.left) / rect.width) * SPRITE_SIZE),
      y: Math.floor(((e.clientY - rect.top) / rect.height) * SPRITE_SIZE)
    }
  }

  const apply = (x: number, y: number, erase: boolean) => {
    if (erase) {
      const next = pixelsRef.current.slice()
      setPixel(next, x, y, [0, 0, 0, 0])
      commit(next)
      return
    }
    if (tool === 'picker') {
      pick(x, y)
      return
    }
    const next = pixelsRef.current.slice()
    const rgba = [...hexToRgba(color), 255] as [number, number, number, number]
    if (tool === 'fill') floodFill(next, x, y, rgba)
    else if (last.current) lineTo(next, last.current, { x, y }, rgba)
    else setPixel(next, x, y, rgba)
    commit(next)
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const { x, y } = pointerPosition(e)
    drawing.current = true
    strokeStart.current = pixels.slice()
    last.current = { x, y }
    apply(x, y, tool === 'eraser' || e.button === 2)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    if (tool === 'fill') return
    const { x, y } = pointerPosition(e)
    if (x < 0 || y < 0 || x >= SPRITE_SIZE || y >= SPRITE_SIZE) return
    apply(x, y, tool === 'eraser' || e.buttons === 2)
    last.current = { x, y }
  }

  const onPointerUp = () => {
    if (!drawing.current) return
    drawing.current = false
    last.current = null
    if (strokeStart.current) {
      setHistory((h) => [...h, strokeStart.current!].slice(-80))
      setFuture([])
      strokeStart.current = null
    }
  }

  const transform = (fn: (src: Uint8Array) => Uint8Array) => {
    pushPixels(fn(pixels))
  }

  const flip = (horizontal: boolean) => {
    const next = new Uint8Array(pixels.length)
    for (let y = 0; y < SPRITE_SIZE; y++)
      for (let x = 0; x < SPRITE_SIZE; x++) {
        const sx = horizontal ? SPRITE_SIZE - 1 - x : x
        const sy = horizontal ? y : SPRITE_SIZE - 1 - y
        const src = (sy * SPRITE_SIZE + sx) * 4
        const dst = (y * SPRITE_SIZE + x) * 4
        next.set(pixels.subarray(src, src + 4), dst)
      }
    pushPixels(next)
  }

  const rotate = () => {
    const next = new Uint8Array(pixels.length)
    for (let y = 0; y < SPRITE_SIZE; y++)
      for (let x = 0; x < SPRITE_SIZE; x++) {
        const src = (y * SPRITE_SIZE + x) * 4
        const dst = (x * SPRITE_SIZE + (SPRITE_SIZE - 1 - y)) * 4
        next.set(pixels.subarray(src, src + 4), dst)
      }
    pushPixels(next)
  }

  const importImage = async () => {
    const result = await window.api.dialog.openImages()
    if (result.canceled || !result.files.length) return
    const image = await decodeImageFile(result.files[0].data)
    const canvas = imageToCanvas(image, 1, true)
    const resized = document.createElement('canvas')
    resized.width = SPRITE_SIZE
    resized.height = SPRITE_SIZE
    const ctx = resized.getContext('2d')!
    ctx.imageSmoothingEnabled = true
    ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE)
    ctx.drawImage(canvas, 0, 0, SPRITE_SIZE, SPRITE_SIZE)
    const data = ctx.getImageData(0, 0, SPRITE_SIZE, SPRITE_SIZE).data
    pushPixels(new Uint8Array(data.buffer))
  }

  const exportPng = async () => {
    const canvas = imageToCanvas({ width: SPRITE_SIZE, height: SPRITE_SIZE, data: pixels }, 1)
    const data = await canvasToPng(canvas)
    await window.api.dialog.saveFiles({ title: 'Exportar sprite', files: [{ name: `sprite-${spriteId}.png`, data }] })
  }

  const undo = () => {
    const previous = history[history.length - 1]
    if (!previous) return
    setFuture((f) => [pixelsRef.current.slice(), ...f].slice(0, 80))
    setHistory((h) => h.slice(0, -1))
    pixelsRef.current = previous
    setPixels(previous)
    setVersion((v) => v + 1)
  }

  const redo = () => {
    const next = future[0]
    if (!next) return
    setHistory((h) => [...h, pixelsRef.current.slice()].slice(-80))
    setFuture((f) => f.slice(1))
    pixelsRef.current = next
    setPixels(next)
    setVersion((v) => v + 1)
  }

  const save = () => {
    if (!spriteId) return
    setSpritePixels(spriteId, pixels, `Editar sprite ${spriteId}`)
    notify(`Sprite ${spriteId} actualizado`, 'success')
    close()
  }

  useEffect(() => {
    if (!spriteId) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      } else if (e.key.toLowerCase() === 'b') setTool('pencil')
      else if (e.key.toLowerCase() === 'e') setTool('eraser')
      else if (e.key.toLowerCase() === 'g') setTool('fill')
      else if (e.key.toLowerCase() === 'i') setTool('picker')
      else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const pixelCount = useMemo(() => {
    let n = 0
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) n++
    return n
  }, [pixels, version])

  if (!spriteId) return null

  return (
    <Modal
      open={!!spriteId}
      onClose={close}
      width="xl"
      title={`Sprite ${spriteId}`}
      subtitle={`${pixelCount} píxeles visibles · ${SPRITE_SIZE}×${SPRITE_SIZE}`}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save}>
            <Save className="size-4" /> Guardar sprite
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-4 md:flex-row">
        <div className="flex w-11 shrink-0 flex-col items-center gap-1 rounded-lg border border-line bg-surface p-1">
          {(
            [
              ['pencil', Pencil, 'Lápiz (B)'],
              ['eraser', Eraser, 'Borrador (E)'],
              ['fill', PaintBucket, 'Relleno (G)'],
              ['picker', Pipette, 'Cuentagotas (I)']
            ] as const
          ).map(([id, Icon, label]) => (
            <IconButton key={id} label={label} active={tool === id} onClick={() => setTool(id)}>
              <Icon className="size-4" />
            </IconButton>
          ))}
          <div className="my-1 h-px w-7 bg-line" />
          <IconButton label="Deshacer (Ctrl+Z)" onClick={undo} disabled={!history.length}>
            <Undo2 className="size-4" />
          </IconButton>
          <IconButton label="Rehacer (Ctrl+Y)" onClick={redo} disabled={!future.length}>
            <Redo2 className="size-4" />
          </IconButton>
          <div className="my-1 h-px w-7 bg-line" />
          <IconButton label="Voltear horizontal" onClick={() => flip(true)}>
            <FlipHorizontal2 className="size-4" />
          </IconButton>
          <IconButton label="Voltear vertical" onClick={() => flip(false)}>
            <FlipVertical2 className="size-4" />
          </IconButton>
          <IconButton label="Rotar 90°" onClick={rotate}>
            <RotateCw className="size-4" />
          </IconButton>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-8 items-center gap-2 rounded-md border border-line bg-surface px-2">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="size-5 cursor-pointer border-0 bg-transparent p-0" />
              <span className="font-mono text-[11px] text-muted">{color}</span>
            </label>
            <div className="flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-1">
              {PALETTE.map((swatch) => (
                <button
                  key={swatch}
                  title={swatch}
                  onClick={() => setColor(swatch)}
                  className={cn('size-4 rounded-[3px] border border-black/40 hover:scale-110', color === swatch && 'ring-1 ring-white')}
                  style={{ background: swatch }}
                />
              ))}
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <IconButton label="Cuadrícula" active={grid} onClick={() => setGrid((g) => !g)}>
                <Grid2x2 className="size-4" />
              </IconButton>
              <Badge>{zoom}x</Badge>
              <input
                type="range"
                min={6}
                max={24}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="h-1.5 w-24 accent-[var(--color-accent)]"
              />
            </div>
          </div>

          <div className="checker flex items-center justify-center rounded-lg border border-line p-5">
            <canvas
              ref={canvasRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={onPointerUp}
              onContextMenu={(e) => e.preventDefault()}
              className="pixel-img cursor-crosshair rounded-sm shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_10px_30px_rgba(0,0,0,0.5)]"
              style={{ touchAction: 'none' }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => void importImage()}>
              <ImagePlus className="size-3.5" /> Importar imagen
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void exportPng()}>
              <Download className="size-3.5" /> Exportar PNG
            </Button>
            <Button size="sm" variant="secondary" onClick={() => pushPixels(new Uint8Array(pixels.length))}>
              <Trash2 className="size-3.5" /> Vaciar
            </Button>
            <span className="ml-auto text-[10.5px] text-dim">
              Clic izquierdo pinta · clic derecho borra · clic derecho con cuentagotas toma color
            </span>
          </div>
        </div>
      </div>
    </Modal>
  )
}
