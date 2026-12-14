import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { cn, formatNumber } from '../lib/utils'

export function StatusBar() {
  const meta = useAppStore((s) => s.meta)
  const project = useAppStore((s) => s.project)
  const dirty = useAppStore((s) => s.dirty)
  const selection = useAppStore((s) => s.selection)
  const toast = useAppStore((s) => s.toast)

  return (
    <footer className="relative flex h-6 shrink-0 items-center gap-3 border-t border-line bg-surface px-3 text-[10.5px] text-dim">
      {meta ? (
        <>
          <span className="flex items-center gap-1.5">
            <span className={cn('size-1.5 rounded-full', dirty ? 'bg-warn' : 'bg-good')} />
            {dirty ? 'Cambios sin guardar' : 'Guardado'}
          </span>
          <span className="h-3 w-px bg-line" />
          <span>Tibia {meta.label}</span>
          <span className="h-3 w-px bg-line" />
          <span className="hidden sm:inline">
            {formatNumber(meta.counts.item)} items · {formatNumber(meta.counts.outfit)} outfits ·{' '}
            {formatNumber(meta.counts.effect)} efectos · {formatNumber(meta.counts.missile)} missiles
          </span>
          <span className="hidden md:inline">· {formatNumber(meta.spriteCount)} sprites</span>
          <span className="ml-auto hidden items-center gap-2 lg:flex">
            {project && (
              <>
                {project.isAssets ? (
                  <>
                    <span>assets: appearances.dat</span>
                    <span>·</span>
                    <span>sheets</span>
                  </>
                ) : (
                  <>
                    <span>dat: {project.features.datFormat}</span>
                    <span>·</span>
                    <span>{project.features.extended ? 'extended' : 'clásico'}</span>
                  </>
                )}
                {project.features.transparency && <span>· alpha</span>}
                {project.features.frameGroups && <span>· frame groups</span>}
              </>
            )}
            {selection && (
              <>
                <span>·</span>
                <span className="text-muted">
                  {selection.category} #{selection.id}
                </span>
              </>
            )}
          </span>
        </>
      ) : (
        <span>Sin cliente abierto</span>
      )}

      {toast && (
        <div
          className={cn(
            'animate-in absolute right-2 bottom-7 z-20 flex max-w-md items-start gap-2 rounded-lg border px-3 py-2 text-[11.5px] shadow-xl',
            toast.kind === 'error' && 'border-bad/40 bg-[#2a1215] text-bad',
            toast.kind === 'success' && 'border-good/30 bg-[#0f2420] text-good',
            toast.kind === 'info' && 'border-line-strong bg-surface-3 text-fg'
          )}
        >
          {toast.kind === 'error' ? (
            <CircleAlert className="mt-px size-3.5 shrink-0" />
          ) : toast.kind === 'success' ? (
            <CircleCheck className="mt-px size-3.5 shrink-0" />
          ) : (
            <Info className="mt-px size-3.5 shrink-0" />
          )}
          {toast.message}
        </div>
      )}
    </footer>
  )
}
