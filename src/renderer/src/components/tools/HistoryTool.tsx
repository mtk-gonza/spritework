import { Download, History, Redo2, Undo2 } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import { Badge, Button, Section } from '../ui'
import { cn } from '../../lib/utils'

export function HistoryTool() {
  const project = useAppStore((s) => s.project)
  const history = useAppStore((s) => s.history)
  const future = useAppStore((s) => s.future)
  const jumpHistory = useAppStore((s) => s.jumpHistory)
  const undo = useAppStore((s) => s.undo)
  const redo = useAppStore((s) => s.redo)
  const notify = useAppStore((s) => s.notify)

  if (!project) return null
  const steps = [...history.map((entry) => ({ label: entry.label, future: false })), ...[...future].reverse().map((entry) => ({ label: entry.label, future: true }))]

  const exportChangelog = async () => {
    const lines = ['# Changelog', '', `Cliente: ${project.label}`, `Fecha: ${new Date().toLocaleString('es')}`, '']
    history.forEach((entry, index) => lines.push(`${index + 1}. ${entry.label}`))
    if (!history.length) lines.push('Sin cambios registrados.')
    const saved = (await window.api.dialog.saveFile({
      title: 'Exportar changelog',
      defaultPath: 'changelog.md',
      filters: [{ name: 'Markdown', extensions: ['md'] }],
      data: new TextEncoder().encode(`${lines.join('\n')}\n`)
    })) as { canceled: boolean }
    if (!saved.canceled) notify('Changelog exportado', 'success')
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={undo} disabled={!history.length}>
          <Undo2 className="size-3.5" /> Deshacer
        </Button>
        <Button size="sm" onClick={redo} disabled={!future.length}>
          <Redo2 className="size-3.5" /> Rehacer
        </Button>
        <Button size="sm" variant="subtle" onClick={() => void exportChangelog()}>
          <Download className="size-3.5" /> Exportar changelog
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <Badge>{history.length} pasos</Badge>
          {future.length > 0 && <Badge tone="warn">{future.length} rehacer</Badge>}
        </div>
      </div>

      <Section title="Línea de tiempo" defaultOpen>
        <div className="relative flex flex-col gap-0.5 pl-4">
          <span className="absolute top-1 bottom-1 left-[5px] w-px bg-line" />
          <button
            onClick={() => jumpHistory(0)}
            className={cn(
              'relative flex items-center gap-2 rounded-md px-2 py-1 text-left text-[11.5px] transition-colors',
              history.length === 0 ? 'bg-accent-soft text-fg' : 'text-muted hover:bg-surface-3'
            )}
          >
            <span className="absolute -left-[13px] size-2 rounded-full border border-line-strong bg-surface" />
            Estado original
          </button>
          {steps.map((step, index) => {
            const stepIndex = index + 1
            const active = stepIndex === history.length
            return (
              <button
                key={`${step.label}-${index}`}
                onClick={() => jumpHistory(stepIndex)}
                className={cn(
                  'relative flex items-center gap-2 rounded-md px-2 py-1 text-left text-[11.5px] transition-colors',
                  active ? 'bg-accent-soft text-fg' : step.future ? 'text-dim hover:bg-surface-3' : 'text-muted hover:bg-surface-3',
                  step.future && 'line-through decoration-line-strong'
                )}
              >
                <span
                  className={cn(
                    'absolute -left-[13px] size-2 rounded-full border',
                    active ? 'border-accent bg-accent' : 'border-line-strong bg-surface'
                  )}
                />
                <span className="w-6 shrink-0 text-right font-mono text-[9.5px] text-dim">{stepIndex}</span>
                <span className="truncate">{step.label}</span>
                {step.future && <span className="ml-auto text-[9px] text-dim">rehacer</span>}
              </button>
            )
          })}
          {!steps.length && (
            <p className="px-2 py-3 text-[11px] text-dim">Aún no hay cambios. Edita flags, recolorea o importa sprites para empezar.</p>
          )}
        </div>
      </Section>

      <Section title="Cómo funciona">
        <p className="text-[11px] leading-relaxed text-muted">
          Cada operación (flags, propiedades, recoloreado, importación, limpieza, borrado…) se agrupa en un solo paso. Puedes
          saltar a cualquier punto de la línea de tiempo y exportar el historial como Markdown para documentar el trabajo.
        </p>
        <div className="mt-2 flex items-center gap-2 text-[10.5px] text-dim">
          <History className="size-3.5" /> {history.length} pasos guardados · máximo 200
        </div>
      </Section>
    </div>
  )
}
