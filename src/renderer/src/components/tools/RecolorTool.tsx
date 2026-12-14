import { useMemo, useState } from 'react'
import { Check, Paintbrush, Sparkles, Wand2 } from 'lucide-react'
import { useAppStore, thingTitle } from '../../store/useAppStore'
import { LOOKS, LOOK_GROUPS, applyManual, applyLook, lookByName } from '../../lib/recolor'
import { hexToRgba, outline, shade, dither } from '../../lib/pixel'
import { rgbaToDataUrl } from '../../lib/image'
import { Badge, Button, Checkbox, Field, NumberInput, Section, TextInput } from '../ui'
import { cn } from '../../lib/utils'

export function RecolorTool() {
  const project = useAppStore((s) => s.project)
  const revision = useAppStore((s) => s.revision)
  const category = useAppStore((s) => s.category)
  const selection = useAppStore((s) => s.selection)
  const multiIds = useAppStore((s) => s.multiIds)
  const applyLookAction = useAppStore((s) => s.applyLook)
  const transformThings = useAppStore((s) => s.transformThings)
  const notify = useAppStore((s) => s.notify)
  const [lookId, setLookId] = useState('gold')
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<string>('Todos')
  const [amount, setAmount] = useState(100)
  const [keepOutline, setKeepOutline] = useState(true)
  const [stretch, setStretch] = useState(true)
  const [copies, setCopies] = useState(1)
  const [includeOriginal, setIncludeOriginal] = useState(true)
  const [hue, setHue] = useState(0)
  const [saturation, setSaturation] = useState(1)
  const [lightness, setLightness] = useState(0)
  const [manualKeepOutline, setManualKeepOutline] = useState(true)

  const targets = multiIds.length ? multiIds : selection?.category === category ? [selection.id] : []
  const look = useMemo(() => lookByName(lookId) ?? LOOKS[0], [lookId])
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return LOOKS.filter((entry) => {
      if (group !== 'Todos' && entry.group !== group) return false
      return !q || entry.name.toLowerCase().includes(q) || entry.id.includes(q)
    })
  }, [query, group])

  const previewSprite = useMemo(() => {
    if (!project) return null
    for (const id of targets) {
      const thing = project.get(category, id)
      if (!thing) continue
      for (const g of thing.groups) {
        const spriteId = g.sprites.find(Boolean)
        if (spriteId) return { spriteId, pixels: project.spr.getPixels(spriteId) }
      }
    }
    return null
  }, [project, category, targets.join(','), revision])

  const previewUrl = useMemo(() => {
    if (!previewSprite) return null
    const pixels = applyLook(previewSprite.pixels, look, {
      amount: amount / 100,
      keepOutline,
      stretch,
      frame: 0
    })
    return rgbaToDataUrl(pixels, 32, 32, 6)
  }, [previewSprite, look, amount, keepOutline, stretch])

  const manualPreviewUrl = useMemo(() => {
    if (!previewSprite) return null
    const pixels = applyManual(previewSprite.pixels, {
      hue,
      saturation,
      lightness,
      keepOutline: manualKeepOutline
    })
    return rgbaToDataUrl(pixels, 32, 32, 6)
  }, [previewSprite, hue, saturation, lightness, manualKeepOutline])

  const apply = () => {
    if (!targets.length) {
      notify('Selecciona uno o varios elementos en el catálogo (Ctrl+clic)', 'error')
      return
    }
    applyLookAction(look.id, { amount: amount / 100, keepOutline, stretch, copies, includeOriginal })
  }

  const applyToCategory = () => {
    if (!project) return
    const ids = project.list(category).map((thing) => thing.id)
    if (!ids.length) return
    if (!window.confirm(`¿Aplicar «${look.name}» a los ${ids.length} ${category}s?`)) return
    applyLookAction(look.id, { amount: amount / 100, keepOutline, stretch, copies: 1, includeOriginal: true }, ids)
  }

  const applyManualAction = () => {
    if (!targets.length) {
      notify('Selecciona un elemento primero', 'error')
      return
    }
    transformThings(`Ajuste HSL`, (pixels) => applyManual(pixels, { hue, saturation, lightness, keepOutline: manualKeepOutline }))
  }

  const quickEffect = (label: string, fn: (pixels: Uint8Array) => Uint8Array) => {
    if (!targets.length) {
      notify('Selecciona un elemento primero', 'error')
      return
    }
    transformThings(label, fn)
  }

  return (
    <div className="grid gap-4 p-4 xl:grid-cols-[240px_minmax(0,1fr)_320px]">
      <aside className="flex flex-col gap-3">
        <Section title="Objetivo">
          <div className="rounded-md border border-line bg-surface px-2.5 py-2 text-[11.5px]">
            {targets.length ? (
              <>
                <div className="font-medium text-fg">
                  {targets.length === 1 ? thingTitle(category, targets[0]) : `${targets.length} elementos (${category})`}
                </div>
                <div className="mt-0.5 text-[10.5px] text-dim">ctrl+clic en la cuadrícula para multiselección</div>
              </>
            ) : (
              <span className="text-dim">Nada seleccionado</span>
            )}
          </div>
        </Section>
        <Section title="Vista previa">
          <div className="checker flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-line-strong">
            {previewUrl ? (
              <img src={previewUrl} alt="Preview" className="pixel-img size-full object-contain" />
            ) : (
              <span className="p-3 text-center text-[10.5px] text-dim">Selecciona algo en el catálogo</span>
            )}
          </div>
        </Section>
        <Section title="Copias (variantes)">
          <Field label="Cantidad" hint="1 = original">
            <NumberInput value={copies} min={1} max={16} onChange={setCopies} className="h-8" />
          </Field>
          <div className="mt-2">
            <Checkbox label="Recolorear el original" checked={includeOriginal} onChange={setIncludeOriginal} />
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-dim">
            Con varias copias se crean duplicados con el look desplazado por frame (útil para gemas, fuegos y brillos animados).
          </p>
        </Section>
      </aside>

      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar look (oro, fuego, hielo…)" className="h-8" />
          </div>
          <select
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            className="focus-ring h-8 rounded-md border border-line bg-surface px-2 text-[12px]"
          >
            <option>Todos</option>
            {LOOK_GROUPS.map((entry) => (
              <option key={entry}>{entry}</option>
            ))}
          </select>
          <Badge>{filtered.length} looks</Badge>
        </div>

        <div className="grid grid-cols-[repeat(auto-fill,minmax(116px,1fr))] gap-2">
          {filtered.map((entry) => {
            const active = entry.id === look.id
            return (
              <button
                key={entry.id}
                onClick={() => setLookId(entry.id)}
                className={cn(
                  'group overflow-hidden rounded-lg border text-left transition-colors',
                  active ? 'border-accent/70 bg-accent-soft/40' : 'border-line bg-surface hover:border-line-strong'
                )}
              >
                <div
                  className="relative h-12 w-full"
                  style={{ background: `linear-gradient(135deg, ${entry.stops.join(', ')})` }}
                >
                  {entry.animated && (
                    <span className="absolute top-1 right-1 rounded bg-black/45 px-1 text-[8px] font-semibold tracking-wide text-white/80 uppercase">
                      anim
                    </span>
                  )}
                  {active && (
                    <span className="absolute top-1 left-1 flex size-4 items-center justify-center rounded-full bg-accent text-white">
                      <Check className="size-3" />
                    </span>
                  )}
                </div>
                <div className="px-2 py-1.5">
                  <div className="truncate text-[11px] font-medium text-fg">{entry.name}</div>
                  <div className="text-[9.5px] text-dim">{entry.group}</div>
                </div>
              </button>
            )
          })}
          {!filtered.length && <p className="py-6 text-center text-[11px] text-dim">Sin resultados.</p>}
        </div>

        <Section title="Ajustes del look">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Intensidad" hint={`${amount}%`}>
              <input
                type="range"
                min={0}
                max={100}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="accent-accent h-8 w-full"
              />
            </Field>
            <div className="flex flex-col gap-1 pt-4">
              <Checkbox label="Respetar contorno oscuro" checked={keepOutline} onChange={setKeepOutline} />
              <Checkbox label="Estirar rango de luz" checked={stretch} onChange={setStretch} />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={apply}>
              <Paintbrush className="size-3.5" /> Aplicar look
            </Button>
            <Button size="sm" onClick={applyToCategory}>
              <Sparkles className="size-3.5" /> A todo el catálogo
            </Button>
          </div>
        </Section>
      </div>

      <aside className="flex flex-col gap-3">
        <Section title="Ajuste manual HSL">
          <div className="checker mb-3 flex h-28 items-center justify-center overflow-hidden rounded-lg border border-line">
            {manualPreviewUrl ? <img src={manualPreviewUrl} alt="HSL preview" className="pixel-img size-full object-contain" /> : <span className="text-[10px] text-dim">sin selección</span>}
          </div>
          <Field label="Matiz" hint={`${hue}°`}>
            <input type="range" min={-180} max={180} value={hue} onChange={(e) => setHue(Number(e.target.value))} className="accent-accent w-full" />
          </Field>
          <Field label="Saturación" hint={`${saturation.toFixed(2)}×`}>
            <input type="range" min={0} max={2} step={0.05} value={saturation} onChange={(e) => setSaturation(Number(e.target.value))} className="accent-accent w-full" />
          </Field>
          <Field label="Luminosidad" hint={`${lightness > 0 ? '+' : ''}${lightness.toFixed(2)}`}>
            <input type="range" min={-0.5} max={0.5} step={0.01} value={lightness} onChange={(e) => setLightness(Number(e.target.value))} className="accent-accent w-full" />
          </Field>
          <Checkbox label="Respetar contorno" checked={manualKeepOutline} onChange={setManualKeepOutline} />
          <Button size="sm" className="mt-2" onClick={applyManualAction}>
            <Wand2 className="size-3.5" /> Aplicar ajuste
          </Button>
        </Section>

        <Section title="Efectos rápidos">
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" onClick={() => quickEffect('Contorno negro', (pixels) => (outline(pixels, [0, 0, 0, 255]), pixels))}>
              Contorno
            </Button>
            <Button size="sm" onClick={() => quickEffect('Aclarar', (pixels) => (shade(pixels, 12), pixels))}>
              Aclarar
            </Button>
            <Button size="sm" onClick={() => quickEffect('Oscurecer', (pixels) => (shade(pixels, -12), pixels))}>
              Oscurecer
            </Button>
            <Button
              size="sm"
              onClick={() =>
                quickEffect('Tramado', (pixels) => (dither(pixels, hexToRgba('#000000', 120), 35), pixels))
              }
            >
              Tramado
            </Button>
            <Button size="sm" variant="ghost" onClick={() => quickEffect('Desaturar', (pixels) => applyManual(pixels, { saturation: 0 }))}>
              Desaturar
            </Button>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-dim">
            Los efectos se aplican a todos los sprites del elemento seleccionado y se pueden deshacer con Ctrl+Z.
          </p>
        </Section>
      </aside>
    </div>
  )
}
