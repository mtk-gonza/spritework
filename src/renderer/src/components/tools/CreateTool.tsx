import { useState } from 'react'
import { Boxes, Copy, ImagePlus, Layers, Wand2 } from 'lucide-react'
import {
  cropImage,
  type RgbaImage,
  type ThingCategory,
  type ThingFlags
} from '@shared/tibia/core/index.ts'
import { useAppStore } from '../../store/useAppStore'
import { decodeImageFile } from '../../lib/image'
import { Badge, Button, Checkbox, Field, NumberInput, Section, Select } from '../ui'

type Mode = 'single' | 'tileset' | 'animation' | 'outfit' | 'spell'

const MODES: Array<{ id: Mode; label: string; hint: string }> = [
  { id: 'single', label: 'Un elemento por imagen', hint: 'Cada PNG se convierte en un item/outfit/efecto/missile.' },
  { id: 'tileset', label: 'Tileset (cuadrícula)', hint: 'Corta la imagen en celdas y crea un elemento por celda.' },
  { id: 'animation', label: 'Hoja de animación', hint: 'Divide la imagen horizontalmente en frames.' },
  { id: 'outfit', label: 'Outfit 4 direcciones', hint: '4 columnas (direcciones) × N filas (frames).' },
  { id: 'spell', label: 'Set de hechizo', hint: 'Imagen 1 = efecto animado; imagen 2 = missile.' }
]

function hasPixels(image: RgbaImage): boolean {
  for (let i = 3; i < image.data.length; i += 4) if (image.data[i]) return true
  return false
}

export function CreateTool() {
  const project = useAppStore((s) => s.project)
  const currentCategory = useAppStore((s) => s.category)
  const createThingFromImage = useAppStore((s) => s.createThingFromImage)
  const createThingFromParts = useAppStore((s) => s.createThingFromParts)
  const duplicateThings = useAppStore((s) => s.duplicateThings)
  const multiIds = useAppStore((s) => s.multiIds)
  const selection = useAppStore((s) => s.selection)
  const selectThing = useAppStore((s) => s.selectThing)
  const notify = useAppStore((s) => s.notify)
  const setCategory = useAppStore((s) => s.setCategory)
  const [category, setCategoryLocal] = useState<ThingCategory>(currentCategory)
  const [mode, setMode] = useState<Mode>('single')
  const [frames, setFrames] = useState(1)
  const [patternX, setPatternX] = useState(1)
  const [patternY, setPatternY] = useState(1)
  const [layers, setLayers] = useState(1)
  const [animationMs, setAnimationMs] = useState(300)
  const [tileSize, setTileSize] = useState(32)
  const [skipEmpty, setSkipEmpty] = useState(true)
  const [flags, setFlags] = useState<ThingFlags>({})
  const [busy, setBusy] = useState(false)

  const setFlag = (key: keyof ThingFlags, value: boolean) => {
    setFlags((current) => {
      const next = { ...current } as Record<string, unknown>
      if (value) next[key] = key === 'ground' ? 100 : key === 'writable' || key === 'writableOnce' ? 255 : true
      else delete next[key]
      return next as ThingFlags
    })
  }

  const pick = async () => {
    const result = await window.api.dialog.openImages()
    if (result.canceled) return
    setBusy(true)
    try {
      const images = await Promise.all(
        result.files.map(async (file: { name: string; data: Uint8Array }) => ({ name: file.name, image: await decodeImageFile(file.data) }))
      )
      const created: number[] = []
      if (mode === 'single') {
        for (const entry of images) {
          const id = createThingFromImage(category, entry.image, {
            flags,
            frames: 1,
            patternX,
            patternY,
            layers,
            tileSize
          })
          if (id) created.push(id)
        }
      } else if (mode === 'tileset') {
        for (const entry of images) {
          const cols = Math.floor(entry.image.width / tileSize)
          const rows = Math.floor(entry.image.height / tileSize)
          for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
              const tile = cropImage(entry.image, col * tileSize, row * tileSize, tileSize, tileSize)
              if (skipEmpty && !hasPixels(tile)) continue
              const id = createThingFromImage(category, tile, { flags, frames: 1, patternX: 1, patternY: 1, layers: 1, tileSize })
              if (id) created.push(id)
            }
          }
        }
      } else if (mode === 'animation') {
        for (const entry of images) {
          const id = createThingFromImage(category, entry.image, {
            flags,
            frames,
            patternX,
            patternY,
            layers,
            animationMs,
            tileSize
          })
          if (id) created.push(id)
        }
      } else if (mode === 'outfit') {
        for (const entry of images) {
          const cell = tileSize
          const rows = Math.max(1, Math.min(frames, Math.floor(entry.image.height / cell)))
          const parts = []
          for (let row = 0; row < rows; row++) {
            for (let direction = 0; direction < 4; direction++) {
              const image = cropImage(entry.image, direction * cell, row * cell, cell, cell)
              if (!hasPixels(image)) continue
              parts.push({ image, frame: row, patternX: direction })
            }
          }
          if (!parts.length) continue
          const id = createThingFromParts('outfit', parts, {
            flags,
            frames: rows,
            patternX: 4,
            patternY: 1,
            layers: 1,
            animationMs,
            tileSize: cell
          })
          if (id) created.push(id)
        }
      } else {
        const [effectImage, missileImage] = images
        if (effectImage) {
          const id = createThingFromImage(
            'effect',
            effectImage.image,
            { flags: { ...flags, animateAlways: true }, frames: Math.max(1, frames), animationMs, patternX, layers, tileSize }
          )
          if (id) created.push(id)
        }
        if (missileImage) {
          const id = createThingFromImage('missile', missileImage.image, {
            flags,
            frames: 1,
            patternX: 3,
            layers,
            tileSize
          })
          if (id) created.push(id)
        }
      }
      if (!created.length) {
        notify('No se creó ningún elemento (¿imágenes vacías?)', 'error')
        return
      }
      notify(`${created.length} elemento(s) creado(s)`, 'success')
      setCategory(category)
      selectThing(category, created[0], true)
    } catch (error) {
      console.error(error)
      notify(`Error al crear: ${(error as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const targets = multiIds.length ? multiIds : selection?.category === currentCategory ? [selection.id] : []

  if (!project) return null

  return (
    <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-3">
        <Section title="Método">
          <div className="grid gap-2 sm:grid-cols-2">
            {MODES.map((entry) => (
              <button
                key={entry.id}
                onClick={() => setMode(entry.id)}
                className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                  mode === entry.id ? 'border-accent/70 bg-accent-soft/40' : 'border-line bg-surface hover:border-line-strong'
                }`}
              >
                <div className="text-[12px] font-medium text-fg">{entry.label}</div>
                <div className="mt-0.5 text-[10.5px] leading-relaxed text-dim">{entry.hint}</div>
              </button>
            ))}
          </div>
        </Section>

        <Section title="Destino y layout">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Categoría">
              <Select value={category} onChange={(e) => setCategoryLocal(e.target.value as ThingCategory)} className="h-8">
                <option value="item">Item</option>
                <option value="outfit">Outfit</option>
                <option value="effect">Efecto</option>
                <option value="missile">Missile</option>
              </Select>
            </Field>
            <Field label="Frames" hint="animación">
              <NumberInput value={frames} min={1} max={64} onChange={setFrames} className="h-8" />
            </Field>
            <Field label="Tamaño de celda" hint="px">
              <Select value={tileSize} onChange={(e) => setTileSize(Number(e.target.value))} className="h-8">
                <option value={32}>32 × 32</option>
                <option value={64}>64 × 64</option>
              </Select>
            </Field>
            <Field label="Patrón X">
              <NumberInput value={patternX} min={1} max={64} onChange={setPatternX} className="h-8" />
            </Field>
            <Field label="Patrón Y">
              <NumberInput value={patternY} min={1} max={64} onChange={setPatternY} className="h-8" />
            </Field>
            <Field label="Capas">
              <NumberInput value={layers} min={1} max={4} onChange={setLayers} className="h-8" />
            </Field>
            <Field label="Duración de frame" hint="ms">
              <NumberInput value={animationMs} min={20} max={10000} onChange={setAnimationMs} className="h-8" />
            </Field>
          </div>
          <div className="mt-2">
            <Checkbox label="Omitir celdas vacías (tileset)" checked={skipEmpty} onChange={setSkipEmpty} />
          </div>
        </Section>

        <Section title="Flags iniciales">
          <div className="grid gap-0.5 sm:grid-cols-2 lg:grid-cols-3">
            <Checkbox label="Suelo (ground)" checked={flags.ground !== undefined} onChange={(v) => setFlag('ground', v)} />
            <Checkbox label="Borde de suelo" checked={flags.groundBorder === true} onChange={(v) => setFlag('groundBorder', v)} />
            <Checkbox label="Suelo completo" checked={flags.fullGround === true} onChange={(v) => setFlag('fullGround', v)} />
            <Checkbox label="Encima (on top)" checked={flags.onTop === true} onChange={(v) => setFlag('onTop', v)} />
            <Checkbox label="Debajo (on bottom)" checked={flags.onBottom === true} onChange={(v) => setFlag('onBottom', v)} />
            <Checkbox label="No caminable" checked={flags.unpassable === true} onChange={(v) => setFlag('unpassable', v)} />
            <Checkbox label="Se puede recoger" checked={flags.pickupable === true} onChange={(v) => setFlag('pickupable', v)} />
            <Checkbox label="Apilable" checked={flags.stackable === true} onChange={(v) => setFlag('stackable', v)} />
            <Checkbox label="Contenedor" checked={flags.container === true} onChange={(v) => setFlag('container', v)} />
            <Checkbox label="Multi-uso" checked={flags.multiUse === true} onChange={(v) => setFlag('multiUse', v)} />
            <Checkbox label="Escribible" checked={flags.writable !== undefined} onChange={(v) => setFlag('writable', v)} />
            <Checkbox label="Rotable" checked={flags.rotatable === true} onChange={(v) => setFlag('rotatable', v)} />
            <Checkbox label="Cambio de piso" checked={flags.floorChange === true} onChange={(v) => setFlag('floorChange', v)} />
            <Checkbox label="Siempre animado" checked={flags.animateAlways === true} onChange={(v) => setFlag('animateAlways', v)} />
          </div>
        </Section>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={() => void pick()} disabled={busy}>
            <ImagePlus className="size-4" /> Elegir imágenes y crear
          </Button>
          <Button
            onClick={() => {
              const transparent = new Uint8Array(32 * 32 * 4)
              const id = createThingFromImage(category, { width: 32, height: 32, data: transparent }, { flags })
              if (id) {
                setCategory(category)
                selectThing(category, id, true)
              }
            }}
          >
            <Wand2 className="size-4" /> Crear vacío
          </Button>
          <Button disabled={!targets.length} onClick={() => duplicateThings(currentCategory, targets)}>
            <Copy className="size-4" /> Duplicar selección
          </Button>
          <Badge tone="accent">{MODES.find((entry) => entry.id === mode)?.label}</Badge>
        </div>
      </div>

      <aside className="flex flex-col gap-3">
        <Section title="Cómo funciona">
          <ul className="list-disc space-y-1.5 pl-4 text-[11px] leading-relaxed text-muted">
            <li>Las imágenes grandes se guardan también como versión de alta resolución (CWM).</li>
            <li>Los tilesets se cortan en celdas de 32 o 64 px; puedes omitir las vacías.</li>
            <li>Los efectos animados reciben el flag «animate always» automáticamente.</li>
            <li>Los outfits se cortan en 4 columnas (direcciones) por fila (frame).</li>
            <li>Todo se puede deshacer con Ctrl+Z y queda en el historial.</li>
          </ul>
        </Section>
        <Section title="Atajos">
          <div className="flex flex-col gap-1 text-[11px] text-muted">
            <span>Ctrl+I · importar imágenes como sprites</span>
            <span>Ctrl+Z / Ctrl+Shift+Z · deshacer / rehacer</span>
            <span>Ctrl+S · guardar cliente</span>
            <span>Ctrl+K · paleta de comandos</span>
          </div>
        </Section>
        <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-[11px] text-dim">
          <Layers className="size-4 text-accent-2" />
          <span>{project.counts()[category]} {category}s en el cliente</span>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-[11px] text-dim">
          <Boxes className="size-4 text-accent-2" />
          <span>{project.spr.count} sprites totales</span>
        </div>
      </aside>
    </div>
  )
}
