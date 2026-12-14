import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, ChevronDown, ChevronUp, Download, Import, Loader2, X } from 'lucide-react'
import {
  formatDiffMarkdown,
  renderThing,
  type ThingCategory,
  type ThingType
} from '@shared/tibia/core/index.ts'
import { useAppStore } from '../../store/useAppStore'
import { imageToCanvas } from '../../lib/image'
import { Badge, Button, Section, TextInput } from '../ui'
import { cn } from '../../lib/utils'

function CompareThumb({ category, id, which }: { category: ThingCategory; id: number; which: 'current' | 'other' }) {
  const project = useAppStore((s) => s.project)
  const compare = useAppStore((s) => s.compare)
  const revision = useAppStore((s) => s.revision)
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const source = which === 'current' ? project : compare?.project
    if (!canvas || !source) return
    const thing = source.get(category, id)
    canvas.width = 40
    canvas.height = 40
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, 40, 40)
    if (!thing) return
    try {
      const image = renderThing(thing, source.spr, {})
      const scaled = imageToCanvas(image, Math.max(1, Math.min(2, Math.floor(40 / Math.max(image.width, image.height)))))
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(scaled, 0, 0)
    } catch {
      /* ignore */
    }
  }, [project, compare, category, id, which, revision])
  return <canvas ref={ref} className="pixel-img size-10" />
}

interface ChangeRow {
  key: string
  kind: 'added' | 'removed' | 'changed' | 'sprite'
  category: ThingCategory
  id: number
  detail: string
}

export function CompareTool() {
  const project = useAppStore((s) => s.project)
  const compare = useAppStore((s) => s.compare)
  const openCompareDialog = useAppStore((s) => s.openCompareDialog)
  const closeCompare = useAppStore((s) => s.closeCompare)
  const importFromCompare = useAppStore((s) => s.importFromCompare)
  const selectThing = useAppStore((s) => s.selectThing)
  const notify = useAppStore((s) => s.notify)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<'all' | ChangeRow['kind']>('all')
  const [index, setIndex] = useState(0)

  const rows = useMemo(() => {
    if (!compare) return [] as ChangeRow[]
    const out: ChangeRow[] = []
    for (const entry of compare.datDiff.added) out.push({ key: `a-${entry.category}-${entry.id}`, kind: 'added', category: entry.category, id: entry.id, detail: 'Solo en el otro cliente' })
    for (const entry of compare.datDiff.removed) out.push({ key: `r-${entry.category}-${entry.id}`, kind: 'removed', category: entry.category, id: entry.id, detail: 'Solo en este cliente' })
    for (const entry of compare.datDiff.changed) out.push({ key: `c-${entry.category}-${entry.id}`, kind: 'changed', category: entry.category, id: entry.id, detail: entry.changes.join('; ') })
    return out
  }, [compare])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (kind !== 'all' && row.kind !== kind) return false
      if (!q) return true
      return String(row.id).includes(q) || row.category.includes(q) || row.detail.toLowerCase().includes(q)
    })
  }, [rows, kind, query])

  useEffect(() => {
    if (!compare) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (event.key.toLowerCase() === 'j') setIndex((value) => Math.min(filtered.length - 1, value + 1))
      if (event.key.toLowerCase() === 'k') setIndex((value) => Math.max(0, value - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [compare, filtered.length])

  const current = filtered[Math.min(index, Math.max(0, filtered.length - 1))]

  const exportReport = async () => {
    if (!compare) return
    const markdown = formatDiffMarkdown(compare.datDiff, compare.spriteDiff, `Diferencias con ${compare.meta.label}`)
    const saved = (await window.api.dialog.saveFile({
      title: 'Guardar informe de diferencias',
      defaultPath: `diff-${compare.meta.label.replace(/[^\w.-]+/g, '-')}.md`,
      filters: [{ name: 'Markdown', extensions: ['md'] }],
      data: new TextEncoder().encode(markdown)
    })) as { canceled: boolean }
    if (!saved.canceled) notify('Informe de diferencias exportado', 'success')
  }

  if (!project) return null

  if (!compare) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="flex size-16 items-center justify-center rounded-2xl border border-line bg-surface-2">
          <ArrowLeftRight className="size-7 text-accent-2" />
        </div>
        <div className="max-w-md">
          <h3 className="text-[14px] font-semibold text-fg">Compara dos clientes</h3>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            Abre un segundo cliente y verás qué items, outfits, efectos y missiles se añadieron, eliminaron o cambiaron, con
            detalles de flags y layout. Puedes importar cosas del otro cliente con un clic.
          </p>
        </div>
        <Button variant="primary" onClick={() => void openCompareDialog()}>
          <ArrowLeftRight className="size-4" /> Elegir cliente para comparar…
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5">
        <Badge tone="accent">{project.label}</Badge>
        <span className="text-[11px] text-dim">vs</span>
        <Badge tone="good">{compare.meta.label}</Badge>
        <span className="text-[11px] text-dim">{compare.meta.name}</span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={() => void exportReport()}>
            <Download className="size-3.5" /> Informe
          </Button>
          <Button size="sm" variant="subtle" onClick={closeCompare}>
            <X className="size-3.5" /> Cerrar comparación
          </Button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-5">
        {(['item', 'outfit', 'effect', 'missile'] as const).map((category) => {
          const counts = compare.datDiff.counts[category]
          const delta = counts.after - counts.before
          return (
            <div key={category} className="rounded-lg border border-line bg-surface px-3 py-2">
              <div className="text-[10px] font-semibold tracking-wide text-dim uppercase">{category}s</div>
              <div className="mt-0.5 font-mono text-[13px] text-fg">
                {counts.before.toLocaleString('es')} <span className="text-dim">→</span> {counts.after.toLocaleString('es')}
              </div>
              <div className={cn('text-[10px]', delta > 0 ? 'text-good' : delta < 0 ? 'text-bad' : 'text-dim')}>
                {delta > 0 ? `+${delta}` : delta === 0 ? 'sin cambios' : delta}
              </div>
            </div>
          )
        })}
        <div className="rounded-lg border border-line bg-surface px-3 py-2">
          <div className="text-[10px] font-semibold tracking-wide text-dim uppercase">Sprites</div>
          <div className="mt-0.5 font-mono text-[13px] text-fg">
            {compare.spriteDiff.before.toLocaleString('es')} <span className="text-dim">→</span> {compare.spriteDiff.after.toLocaleString('es')}
          </div>
          <div className="text-[10px] text-dim">
            +{compare.spriteDiff.added.length} · ~{compare.spriteDiff.changed.length} · -{compare.spriteDiff.removed.length}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filtrar cambios por id o texto…" className="h-8" />
        </div>
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as typeof kind)}
          className="focus-ring h-8 rounded-md border border-line bg-surface px-2 text-[12px]"
        >
          <option value="all">Todo</option>
          <option value="added">Añadidos</option>
          <option value="removed">Eliminados</option>
          <option value="changed">Cambiados</option>
        </select>
        <Badge>{filtered.length} cambios</Badge>
        <Button size="sm" variant="subtle" onClick={() => setIndex((value) => Math.max(0, value - 1))} title="Anterior (K)">
          <ChevronUp className="size-3.5" />
        </Button>
        <Button size="sm" variant="subtle" onClick={() => setIndex((value) => Math.min(filtered.length - 1, value + 1))} title="Siguiente (J)">
          <ChevronDown className="size-3.5" />
        </Button>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="overflow-hidden rounded-lg border border-line">
          <div className="grid grid-cols-[86px_60px_1fr] border-b border-line bg-surface-2 px-3 py-2 text-[10px] font-semibold tracking-wide text-dim uppercase">
            <span>Tipo</span>
            <span>Id</span>
            <span>Detalle</span>
          </div>
          <div className="scroll-thin max-h-[420px] overflow-auto">
            {filtered.map((row, rowIndex) => (
              <button
                key={row.key}
                onClick={() => {
                  setIndex(rowIndex)
                  selectThing(row.category, row.id, true)
                }}
                className={cn(
                  'grid w-full grid-cols-[86px_60px_1fr] items-center gap-2 border-b border-line/60 px-3 py-1.5 text-left text-[11.5px] transition-colors last:border-b-0 hover:bg-surface-3',
                  rowIndex === index && 'bg-accent-soft/40'
                )}
              >
                <span
                  className={cn(
                    'inline-flex w-fit rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase',
                    row.kind === 'added' && 'border-good/40 bg-good/10 text-good',
                    row.kind === 'removed' && 'border-bad/40 bg-bad/10 text-bad',
                    row.kind === 'changed' && 'border-warn/40 bg-warn/10 text-warn'
                  )}
                >
                  {row.kind === 'added' ? 'añadido' : row.kind === 'removed' ? 'eliminado' : 'cambiado'}
                </span>
                <span className="font-mono text-[10.5px] text-fg">
                  {row.category} {row.id}
                </span>
                <span className="truncate text-muted" title={row.detail}>
                  {row.detail}
                </span>
              </button>
            ))}
            {!filtered.length && <p className="px-3 py-8 text-center text-[11px] text-dim">Sin diferencias con este filtro.</p>}
          </div>
        </div>

        <aside className="flex flex-col gap-3">
          <Section title="Vista del cambio" defaultOpen>
            {current ? (
              <div className="flex flex-col gap-2">
                <div className="text-[12px] font-medium text-fg">
                  {current.category} {current.id}
                </div>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-md border border-line bg-surface p-2">
                    <div className="text-[9.5px] text-dim uppercase">Actual</div>
                    <div className="checker mt-1 flex h-12 items-center justify-center rounded">
                      <CompareThumb category={current.category} id={current.id} which="current" />
                    </div>
                  </div>
                  <div className="rounded-md border border-line bg-surface p-2">
                    <div className="text-[9.5px] text-dim uppercase">Otro</div>
                    <div className="checker mt-1 flex h-12 items-center justify-center rounded">
                      <CompareThumb category={current.category} id={current.id} which="other" />
                    </div>
                  </div>
                </div>
                <p className="text-[10.5px] leading-relaxed text-muted">{current.detail}</p>
                <Button size="sm" onClick={() => importFromCompare(current.category, current.id)}>
                  <Import className="size-3.5" /> Importar del otro cliente
                </Button>
              </div>
            ) : (
              <p className="text-[11px] text-dim">Nada seleccionado.</p>
            )}
          </Section>
          <Section title="Navegación">
            <p className="text-[10.5px] leading-relaxed text-muted">
              Usa <span className="font-mono text-fg">J</span> y <span className="font-mono text-fg">K</span> para recorrer los
              cambios. Al hacer clic en uno se abre su editor. La importación convierte las cosas al layout del cliente actual.
            </p>
            <div className="mt-2 flex items-center gap-2 text-[10.5px] text-dim">
              <Loader2 className="size-3" /> Posición {filtered.length ? index + 1 : 0} / {filtered.length}
            </div>
          </Section>
        </aside>
      </div>
    </div>
  )
}
