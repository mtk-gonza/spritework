import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, RefreshCw, Search, Wrench } from 'lucide-react'
import {
  formatProblemsMarkdown,
  validateClient,
  type Problem,
  type Severity
} from '@shared/tibia/core/index.ts'
import { useAppStore } from '../../store/useAppStore'
import { Badge, Button, Checkbox, Section, TextInput } from '../ui'
import { cn } from '../../lib/utils'

const SEVERITY_LABEL: Record<Severity, string> = { error: 'Error', warning: 'Aviso', info: 'Nota' }

export function ChecksTool() {
  const project = useAppStore((s) => s.project)
  const revision = useAppStore((s) => s.revision)
  const selectThing = useAppStore((s) => s.selectThing)
  const openSpriteEditor = useAppStore((s) => s.openSpriteEditor)
  const notify = useAppStore((s) => s.notify)
  const removeUnusedSprites = useAppStore((s) => s.removeUnusedSprites)
  const mergeDuplicateSprites = useAppStore((s) => s.mergeDuplicateSprites)
  const [emptyThings, setEmptyThings] = useState(false)
  const [severity, setSeverity] = useState<Severity | 'all'>('all')
  const [query, setQuery] = useState('')
  const [run, setRun] = useState(0)

  const report = useMemo(() => {
    if (!project) return null
    void run
    return validateClient(
      { dat: project.dat, features: project.features, spr: project.spr },
      { emptyThings, limit: 20000 }
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, revision, emptyThings, run])

  const filtered = useMemo(() => {
    if (!report) return [] as Problem[]
    const q = query.trim().toLowerCase()
    return report.problems.filter((problem) => {
      if (severity !== 'all' && problem.severity !== severity) return false
      if (!q) return true
      return (
        problem.message.toLowerCase().includes(q) ||
        problem.code.toLowerCase().includes(q) ||
        String(problem.id ?? '').includes(q) ||
        (problem.category ?? '').includes(q)
      )
    })
  }, [report, severity, query])

  const exportReport = async () => {
    if (!report) return
    const saved = (await window.api.dialog.saveFile({
      title: 'Guardar informe de chequeos',
      defaultPath: 'spritework-chequeos.md',
      filters: [{ name: 'Markdown', extensions: ['md'] }],
      data: new TextEncoder().encode(formatProblemsMarkdown(report, `Chequeos de ${project?.label ?? ''}`))
    })) as { canceled: boolean }
    if (!saved.canceled) notify('Informe exportado', 'success')
  }

  if (!project || !report) return null

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="grid gap-2 sm:grid-cols-4">
        <Stat label="Errores" value={report.errors} tone="bad" />
        <Stat label="Avisos" value={report.warnings} tone="warn" />
        <Stat label="Notas" value={report.infos} tone="accent" />
        <Stat label="Problemas" value={report.problems.length + report.truncated} tone="neutral" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setRun((value) => value + 1)}>
          <RefreshCw className="size-3.5" /> Analizar de nuevo
        </Button>
        <Button size="sm" onClick={() => void exportReport()}>
          <Download className="size-3.5" /> Exportar informe
        </Button>
        <Button size="sm" variant="subtle" onClick={() => removeUnusedSprites()}>
          <Wrench className="size-3.5" /> Eliminar sprites sin usar
        </Button>
        <Button size="sm" variant="subtle" onClick={() => mergeDuplicateSprites()}>
          <Wrench className="size-3.5" /> Fusionar duplicados
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <Checkbox label="Incluir cosas vacías" checked={emptyThings} onChange={setEmptyThings} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-dim" />
          <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filtrar por mensaje, id o categoría…" className="h-8 pl-8" />
        </div>
        <select
          value={severity}
          onChange={(e) => setSeverity(e.target.value as Severity | 'all')}
          className="focus-ring h-8 rounded-md border border-line bg-surface px-2 text-[12px]"
        >
          <option value="all">Todo</option>
          <option value="error">Errores</option>
          <option value="warning">Avisos</option>
          <option value="info">Notas</option>
        </select>
        <Badge>{filtered.length} listados</Badge>
      </div>

      <div className="overflow-hidden rounded-lg border border-line">
        <div className="grid grid-cols-[90px_110px_1fr] border-b border-line bg-surface-2 px-3 py-2 text-[10px] font-semibold tracking-wide text-dim uppercase">
          <span>Severidad</span>
          <span>Dónde</span>
          <span>Problema</span>
        </div>
        <div className="scroll-thin max-h-[520px] overflow-auto">
          {filtered.map((problem, index) => (
            <button
              key={`${problem.code}-${problem.category}-${problem.id}-${problem.spriteId}-${index}`}
              onClick={() => {
                if (problem.category && problem.id) selectThing(problem.category, problem.id, true)
                else if (problem.spriteId) openSpriteEditor(problem.spriteId)
              }}
              className="grid w-full grid-cols-[90px_110px_1fr] items-center gap-2 border-b border-line/60 px-3 py-2 text-left text-[11.5px] transition-colors last:border-b-0 hover:bg-surface-3"
            >
              <span
                className={cn(
                  'inline-flex w-fit items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase',
                  problem.severity === 'error' && 'border-bad/40 bg-bad/10 text-bad',
                  problem.severity === 'warning' && 'border-warn/40 bg-warn/10 text-warn',
                  problem.severity === 'info' && 'border-accent/40 bg-accent-soft text-accent-2'
                )}
              >
                {problem.severity === 'error' ? <AlertTriangle className="size-3" /> : <CheckCircle2 className="size-3" />}
                {SEVERITY_LABEL[problem.severity]}
              </span>
              <span className="truncate font-mono text-[10px] text-muted">
                {problem.category ? `${problem.category} ${problem.id}` : problem.spriteId ? `sprite ${problem.spriteId}` : '—'}
              </span>
              <span className="min-w-0 truncate text-fg" title={problem.message}>
                {problem.message}
                <span className="ml-2 font-mono text-[9.5px] text-dim">{problem.code}</span>
              </span>
            </button>
          ))}
          {!filtered.length && <p className="px-3 py-8 text-center text-[11.5px] text-dim">Sin problemas con este filtro.</p>}
        </div>
      </div>

      <Section title="Qué se comprueba">
        <div className="grid gap-1 text-[11px] leading-relaxed text-muted sm:grid-cols-2">
          <span>· Sprites referenciados que no existen en el SPR</span>
          <span>· Sprites fuera de rango para clientes sin ids extendidos</span>
          <span>· Flags no soportados por la versión (se perderían al guardar)</span>
          <span>· Dimensiones, capas, patrones y frames inválidos</span>
          <span>· Slots de sprites que no coinciden con el layout</span>
          <span>· Duraciones de animación incorrectas</span>
          <span>· Luces fuera de rango y flags desconocidos</span>
          <span>· Sprites sin usar y cosas sin sprites</span>
        </div>
      </Section>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone: 'bad' | 'warn' | 'accent' | 'neutral' }) {
  return (
    <div
      className={cn(
        'rounded-lg border px-3 py-2.5',
        tone === 'bad' && 'border-bad/30 bg-bad/5',
        tone === 'warn' && 'border-warn/30 bg-warn/5',
        tone === 'accent' && 'border-accent/30 bg-accent-soft/40',
        tone === 'neutral' && 'border-line bg-surface'
      )}
    >
      <div className="text-[10px] font-semibold tracking-wide text-dim uppercase">{label}</div>
      <div className="mt-0.5 font-mono text-xl font-semibold text-fg">{value.toLocaleString('es')}</div>
    </div>
  )
}
