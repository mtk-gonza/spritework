import { useEffect, useState } from 'react'
import { Command, FolderOpen, Maximize2, Minus, Redo2, Save, Undo2, X } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { IconButton } from './ui'
import { cn } from '../lib/utils'

function WindowButton({ label, onClick, danger, children }: { label: string; onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'no-drag flex h-9 w-11 items-center justify-center text-muted transition-colors hover:bg-surface-3 hover:text-fg',
        danger && 'hover:bg-red-600 hover:text-white'
      )}
    >
      {children}
    </button>
  )
}

export function TitleBar() {
  const meta = useAppStore((s) => s.meta)
  const dirty = useAppStore((s) => s.dirty)
  const openClientDialog = useAppStore((s) => s.openClientDialog)
  const save = useAppStore((s) => s.save)
  const undo = useAppStore((s) => s.undo)
  const redo = useAppStore((s) => s.redo)
  const canUndo = useAppStore((s) => s.history.length > 0)
  const canRedo = useAppStore((s) => s.future.length > 0)
  const setPalette = useAppStore((s) => s.setPalette)
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    void window.api.window.isMaximized().then(setMaximized)
    return window.api.window.onState(({ maximized: m }) => setMaximized(m))
  }, [])

  return (
    <header className="drag-region flex h-11 shrink-0 items-center border-b border-line bg-surface">
      <div className="flex items-center gap-2.5 px-3">
        <div className="gradient-brand flex size-6 items-center justify-center rounded-md shadow-lg shadow-accent/20">
          <svg viewBox="0 0 16 16" className="size-3.5 fill-white">
            <rect x="1" y="1" width="6" height="6" rx="1" />
            <rect x="9" y="1" width="6" height="6" rx="1" opacity="0.55" />
            <rect x="1" y="9" width="6" height="6" rx="1" opacity="0.55" />
            <rect x="9" y="9" width="6" height="6" rx="1" />
          </svg>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-[12.5px] font-semibold tracking-tight text-fg">Spritework</span>
          <span className="text-[10px] font-medium tracking-[0.14em] text-dim uppercase">Desktop</span>
        </div>
      </div>

      <div className="no-drag ml-2 flex min-w-0 items-center gap-1.5 border-l border-line pl-3">
        <IconButton label="Abrir cliente (Ctrl+O)" onClick={() => void openClientDialog()}>
          <FolderOpen className="size-4" />
        </IconButton>
        <IconButton label="Guardar (Ctrl+S)" disabled={!meta} onClick={() => void save()}>
          <Save className={cn('size-4', dirty && 'text-accent-2')} />
        </IconButton>
        <div className="mx-1 h-4 w-px bg-line" />
        <IconButton label="Deshacer (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
          <Undo2 className="size-4" />
        </IconButton>
        <IconButton label="Rehacer (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo}>
          <Redo2 className="size-4" />
        </IconButton>
        <IconButton label="Paleta de comandos (Ctrl+Shift+P)" onClick={() => setPalette(true)}>
          <Command className="size-4" />
        </IconButton>
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-center gap-2 px-4">
        {meta ? (
          <div className="flex min-w-0 items-center gap-2 text-[11.5px] text-muted">
            <span className="truncate font-medium text-fg">{meta.name}</span>
            <span className="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-accent-2">
              {meta.label}
            </span>
            {dirty && <span className="size-1.5 rounded-full bg-warn" title="Cambios sin guardar" />}
          </div>
        ) : (
          <span className="text-[11.5px] text-dim">Editor de clientes Tibia · 7.10 – 15.x</span>
        )}
      </div>

      <div className="no-drag flex items-center">
        <WindowButton label="Minimizar" onClick={() => void window.api.window.minimize()}>
          <Minus className="size-4" />
        </WindowButton>
        <WindowButton label={maximized ? 'Restaurar' : 'Maximizar'} onClick={() => void window.api.window.maximize()}>
          <Maximize2 className="size-3.5" />
        </WindowButton>
        <WindowButton label="Cerrar" danger onClick={() => void window.api.window.close()}>
          <X className="size-4" />
        </WindowButton>
      </div>
    </header>
  )
}
