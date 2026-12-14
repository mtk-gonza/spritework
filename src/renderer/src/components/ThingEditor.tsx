import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Layers3, Pause, Play, Trash2, ZoomIn } from 'lucide-react'
import {
  FrameGroupType,
  OUTFIT_COLOR_COUNT,
  renderThing,
  spriteIndex,
  outfitColor,
  type OutfitColors,
  type ThingCategory,
  type ThingType
} from '@shared/tibia/core/index.ts'
import { useAppStore, thingTitle } from '../store/useAppStore'
import { Button, Field, IconButton, NumberInput, Section, Select } from './ui'
import { SpriteThumb } from './thumbs'
import { imageToCanvas } from '../lib/image'
import { cn } from '../lib/utils'

const DIRECTIONS = ['Sur', 'Este', 'Oeste', 'Norte']

function ThingPreview({
  thing,
  frame,
  patternX,
  patternY,
  patternZ,
  group,
  zoom,
  background,
  colors,
  revision
}: {
  thing: ThingType
  frame: number
  patternX: number
  patternY: number
  patternZ: number
  group: number
  zoom: number
  background: 'checker' | 'dark' | 'light'
  colors?: OutfitColors
  revision: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const image = renderThing(thing, useAppStore.getState().project!.spr, {
      group,
      frame,
      patternX,
      patternY,
      patternZ,
      layer: 0,
      outfitColors: colors
    })
    const source = imageToCanvas(image, zoom)
    canvas.width = source.width
    canvas.height = source.height
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, source.width, source.height)
    ctx.drawImage(source, 0, 0)
  }, [thing, frame, patternX, patternY, patternZ, group, zoom, colors, revision])

  return (
    <div
      className={cn(
        'flex min-h-[280px] flex-1 items-center justify-center rounded-lg border border-line p-6',
        background === 'checker' && 'checker',
        background === 'light' && 'checker-light',
        background === 'dark' && 'bg-[#0a0c11]'
      )}
    >
      <canvas ref={ref} className="pixel-img max-h-full max-w-full object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.55)]" />
    </div>
  )
}

export function ThingEditor({ category, thingId }: { category: ThingCategory; thingId: number }) {
  const project = useAppStore((s) => s.project)
  const revision = useAppStore((s) => s.revision)
  const openSpriteEditor = useAppStore((s) => s.openSpriteEditor)
  const exportThing = useAppStore((s) => s.exportThing)
  const mutateThing = useAppStore((s) => s.mutateThing)

  const [group, setGroup] = useState(0)
  const [frame, setFrame] = useState(0)
  const [patternX, setPatternX] = useState(0)
  const [patternY, setPatternY] = useState(0)
  const [patternZ, setPatternZ] = useState(0)
  const [zoom, setZoom] = useState(4)
  const [playing, setPlaying] = useState(true)
  const [background, setBackground] = useState<'checker' | 'dark' | 'light'>('checker')
  const [colors, setColors] = useState<OutfitColors>({ head: 78, body: 88, legs: 100, feet: 115 })

  const thing = project?.get(category, thingId)
  const frames = thing?.groups[Math.min(group, (thing?.groups.length ?? 1) - 1)]?.frames ?? 1
  const frameGroup = thing?.groups[Math.min(group, (thing?.groups.length ?? 1) - 1)]

  useEffect(() => {
    setGroup(0)
    setFrame(0)
    setPatternX(0)
    setPatternY(0)
    setPatternZ(0)
  }, [category, thingId])

  useEffect(() => {
    if (!playing || !frameGroup || frameGroup.frames <= 1) return
    const duration = frameGroup.animation?.durations[frame]?.min ?? 100
    const timer = window.setTimeout(() => setFrame((f) => (f + 1) % frameGroup.frames), Math.max(20, duration))
    return () => window.clearTimeout(timer)
  }, [playing, frame, frameGroup])

  useEffect(() => {
    if (!thing) return
    if (frame >= (thing.groups[0]?.frames ?? 1)) setFrame(0)
  }, [thing, frame])

  const spriteSlots = useMemo(() => {
    if (!frameGroup) return []
    const slots: Array<{ index: number; spriteId: number; w: number; h: number; layer: number; px: number; py: number; pz: number; frame: number }> = []
    for (let f = 0; f < frameGroup.frames; f++)
      for (let z = 0; z < frameGroup.patternZ; z++)
        for (let y = 0; y < frameGroup.patternY; y++)
          for (let x = 0; x < frameGroup.patternX; x++)
            for (let l = 0; l < frameGroup.layers; l++)
              for (let h = 0; h < frameGroup.height; h++)
                for (let w = 0; w < frameGroup.width; w++) {
                  const index = spriteIndex(frameGroup, w, h, l, x, y, z, f)
                  slots.push({ index, spriteId: frameGroup.sprites[index] ?? 0, w, h, layer: l, px: x, py: y, pz: z, frame: f })
                }
    return slots
  }, [frameGroup])

  if (!project || !thing || !frameGroup) {
    return <div className="grid h-full place-items-center text-[12px] text-dim">Selecciona un elemento del catálogo.</div>
  }

  const dropImage = async (spriteId: number) => {
    const result = await window.api.dialog.openImages()
    if (result.canceled || !result.files.length) return
    await useAppStore.getState().replaceSpriteFromImage(spriteId, result.files[0].data)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-surface/50 px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[10px] text-accent-2">{thing.id}</span>
          <span className="truncate text-[13px] font-semibold text-fg">{thingTitle(category, thingId)}</span>
          {thing.flags.market?.name && <span className="truncate text-[11.5px] text-muted">· {thing.flags.market.name}</span>}
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <Select value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="h-7 w-[84px] text-[11.5px]">
            {[1, 2, 3, 4, 6, 8].map((z) => (
              <option key={z} value={z}>
                {z}x
              </option>
            ))}
          </Select>
          <IconButton label="Exportar hoja PNG" onClick={() => void exportThing(category, thingId)}>
            <Download className="size-4" />
          </IconButton>
          <IconButton
            label="Eliminar elemento"
            onClick={() => {
              if (!window.confirm(`¿Eliminar ${thingTitle(category, thingId)}?`)) return
              project.remove(category, thingId)
              useAppStore.getState().bump()
              useAppStore.getState().notify(`${thingTitle(category, thingId)} eliminado`)
            }}
          >
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      </div>

      <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4">
        <div className="flex min-h-0 flex-1 gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <ThingPreview
              thing={thing}
              frame={Math.min(frame, frameGroup.frames - 1)}
              patternX={patternX}
              patternY={patternY}
              patternZ={patternZ}
              group={group}
              zoom={zoom}
              background={background}
              colors={category === 'outfit' && frameGroup.layers > 1 ? colors : undefined}
              revision={revision}
            />
            <div className="flex items-center gap-2">
              <Button size="sm" variant={playing ? 'primary' : 'secondary'} onClick={() => setPlaying((p) => !p)}>
                {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                {playing ? 'Pausar' : 'Reproducir'}
              </Button>
              <div className="flex flex-1 items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, frameGroup.frames - 1)}
                  value={Math.min(frame, frameGroup.frames - 1)}
                  onChange={(e) => setFrame(Number(e.target.value))}
                  className="h-1.5 flex-1 accent-[var(--color-accent)]"
                />
                <span className="w-20 text-right font-mono text-[10.5px] text-muted">
                  frame {Math.min(frame, frameGroup.frames - 1) + 1}/{frameGroup.frames}
                </span>
              </div>
              <div className="flex items-center gap-1 rounded-md border border-line bg-surface-2 p-0.5">
                {(['checker', 'dark', 'light'] as const).map((bg) => (
                  <button
                    key={bg}
                    onClick={() => setBackground(bg)}
                    title={bg}
                    className={cn(
                      'size-6 rounded border border-transparent',
                      bg === 'checker' && 'checker',
                      bg === 'dark' && 'bg-[#0a0c11]',
                      bg === 'light' && 'bg-[#e9ecf3]',
                      background === bg && 'border-accent/70'
                    )}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex w-[260px] shrink-0 flex-col gap-1 overflow-hidden rounded-lg border border-line bg-surface-2/40">
            <Section title="Vista">
              <div className="grid grid-cols-2 gap-2">
                <Field label="Grupo">
                  <Select value={group} onChange={(e) => setGroup(Number(e.target.value))}>
                    {thing.groups.map((g, i) => (
                      <option key={i} value={i}>
                        {g.type === FrameGroupType.Moving ? 'Movimiento' : 'Reposo'} {i}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Zoom">
                  <div className="flex h-8 items-center gap-1 rounded-md border border-line bg-surface px-2 text-[11.5px] text-muted">
                    <ZoomIn className="size-3.5" /> {zoom}x
                  </div>
                </Field>
                {frameGroup.patternX > 0 && (
                  <Field label="Patrón X" hint={`${patternX + 1}/${frameGroup.patternX}`}>
                    <NumberInput value={patternX} min={0} max={frameGroup.patternX - 1} onChange={setPatternX} />
                  </Field>
                )}
                {frameGroup.patternY > 0 && (
                  <Field label="Patrón Y" hint={`${patternY + 1}/${frameGroup.patternY}`}>
                    <NumberInput value={patternY} min={0} max={frameGroup.patternY - 1} onChange={setPatternY} />
                  </Field>
                )}
                {frameGroup.patternZ > 0 && (
                  <Field label="Patrón Z" hint={`${patternZ + 1}/${frameGroup.patternZ}`}>
                    <NumberInput value={patternZ} min={0} max={frameGroup.patternZ - 1} onChange={setPatternZ} />
                  </Field>
                )}
                <Field label="Capa" hint={`${frameGroup.layers}`}>
                  <div className="flex h-8 items-center rounded-md border border-line bg-surface px-2 text-[11.5px] text-muted">
                    {frameGroup.layers === 2 ? 'Base + plantilla' : 'Base'}
                  </div>
                </Field>
              </div>
              <div className="mt-2 flex flex-col gap-1 text-[10.5px] text-dim">
                <span>
                  Tamaño: {frameGroup.width}×{frameGroup.height} tiles · {frameGroup.frames} frame(s)
                </span>
                <span>
                  Layout: {frameGroup.width * frameGroup.height * frameGroup.layers * frameGroup.patternX * frameGroup.patternY * frameGroup.patternZ * frameGroup.frames} sprites
                </span>
              </div>
            </Section>

            {category === 'outfit' && frameGroup.layers > 1 && (
              <Section title="Colores del outfit">
                <div className="grid grid-cols-2 gap-2">
                  {(['head', 'body', 'legs', 'feet'] as const).map((part) => {
                    const rgb = outfitColor(colors[part])
                    const label = part === 'head' ? 'Cabeza' : part === 'body' ? 'Cuerpo' : part === 'legs' ? 'Piernas' : 'Pies'
                    return (
                      <Field key={part} label={label} hint={String(colors[part])}>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="size-6 shrink-0 rounded border border-line-strong"
                            style={{ background: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` }}
                          />
                          <NumberInput
                            value={colors[part]}
                            min={0}
                            max={OUTFIT_COLOR_COUNT - 1}
                            onChange={(v) => setColors({ ...colors, [part]: Math.max(0, Math.min(OUTFIT_COLOR_COUNT - 1, v)) })}
                          />
                        </div>
                      </Field>
                    )
                  })}
                </div>
                <div
                  className="mt-2 grid gap-[2px]"
                  style={{ gridTemplateColumns: 'repeat(19, minmax(0, 1fr))' }}
                >
                  {Array.from({ length: OUTFIT_COLOR_COUNT }, (_, i) => {
                    const rgb = outfitColor(i)
                    return (
                      <button
                        key={i}
                        title={`Color ${i}`}
                        className="aspect-square rounded-[2px] border border-black/30 hover:scale-125"
                        style={{ background: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` }}
                        onClick={() => setColors({ ...colors, body: i })}
                      />
                    )
                  })}
                </div>
              </Section>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-line bg-surface-2/40">
          <div className="flex items-center gap-2 px-3 py-2">
            <Layers3 className="size-3.5 text-accent-2" />
            <span className="text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">Sprites del frame group</span>
            <span className="ml-auto text-[10.5px] text-dim">clic para editar · suelta una imagen para reemplazar</span>
          </div>
          <div className="flex flex-wrap gap-1.5 px-3 pb-3">
            {spriteSlots.map((slot) => (
              <button
                key={slot.index}
                disabled={!slot.spriteId}
                onClick={() => slot.spriteId && openSpriteEditor(slot.spriteId)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  if (slot.spriteId) void dropImage(slot.spriteId)
                }}
                title={
                  slot.spriteId
                    ? `Sprite ${slot.spriteId} · frame ${slot.frame + 1} · capa ${slot.layer} · patrón ${slot.px},${slot.py},${slot.pz}`
                    : 'Slot vacío'
                }
                className={cn(
                  'checker flex size-11 items-center justify-center rounded border transition-colors',
                  slot.spriteId ? 'border-line-strong hover:border-accent/70' : 'border-dashed border-line opacity-40'
                )}
              >
                {slot.spriteId ? <SpriteThumb id={slot.spriteId} /> : <span className="text-[9px] text-dim">—</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface-2/40 px-3 py-2.5">
          <span className="mr-auto text-[11px] text-muted">Operaciones rápidas</span>
          <Button size="sm" onClick={() => void exportThing(category, thingId)}>
            <Download className="size-3.5" /> Exportar hoja
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              if (!window.confirm(`¿Vaciar los sprites de ${thingTitle(category, thingId)}?`)) return
              mutateThing('Vaciar sprites', (t) => {
                for (const g of t.groups) g.sprites = g.sprites.map(() => 0)
              })
            }}
          >
            Vaciar sprites
          </Button>
        </div>
      </div>
    </div>
  )
}

export { DIRECTIONS }
