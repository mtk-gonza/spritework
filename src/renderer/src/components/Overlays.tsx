import { BadgeCheck, Boxes, FolderOpen, Loader2, ShieldCheck } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { Badge, Button, Modal } from './ui'
import { formatBytes } from '../lib/utils'

export function AboutModal() {
  const open = useAppStore((s) => s.aboutOpen)
  const setOpen = useAppStore((s) => s.setAbout)
  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Spritework Desktop" subtitle="Editor de clientes Tibia para escritorio" width="sm">
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-center gap-3">
          <div className="gradient-brand flex size-12 items-center justify-center rounded-xl shadow-lg shadow-accent/25">
            <svg viewBox="0 0 16 16" className="size-6 fill-white">
              <rect x="1" y="1" width="6" height="6" rx="1" />
              <rect x="9" y="1" width="6" height="6" rx="1" opacity="0.55" />
              <rect x="1" y="9" width="6" height="6" rx="1" opacity="0.55" />
              <rect x="9" y="9" width="6" height="6" rx="1" />
            </svg>
          </div>
          <div>
            <div className="text-[15px] font-semibold text-fg">Spritework Desktop</div>
            <div className="font-mono text-[11px] text-dim">v0.1.0 · build local</div>
          </div>
        </div>
        <p className="text-[12px] leading-relaxed text-muted">
          Inspirado en el editor web{' '}
          <button className="text-accent-2 underline-offset-2 hover:underline" onClick={() => void window.api.shell.openExternal('https://spritework.otservers.online/')}>
            spritework.otservers.online
          </button>
          . Funciona completamente offline con tus propios archivos de cliente.
        </p>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { icon: ShieldCheck, title: 'Local', text: 'Sin subidas' },
            { icon: BadgeCheck, title: '7.10 – 15.x', text: 'dat/spr' },
            { icon: FolderOpen, title: 'Backups', text: 'Automáticos' }
          ].map((item) => (
            <div key={item.title} className="rounded-lg border border-line bg-surface px-2 py-3">
              <item.icon className="mx-auto mb-1 size-4 text-accent-2" />
              <div className="text-[11px] font-semibold text-fg">{item.title}</div>
              <div className="text-[10px] text-dim">{item.text}</div>
            </div>
          ))}
        </div>
        <div className="rounded-lg border border-line bg-surface px-3 py-2.5 text-[10.5px] leading-relaxed text-dim">
          <Boxes className="mb-1 size-3.5 text-muted" />
          Núcleo de lectura/escritura basado en OpenTibia Tools (ISC). Tibia es una marca de CipSoft GmbH; este
          proyecto no está afiliado ni distribuye assets del juego.
        </div>
        <div className="flex justify-end">
          <Button onClick={() => setOpen(false)}>Cerrar</Button>
        </div>
      </div>
    </Modal>
  )
}

export function LoadingOverlay() {
  const loading = useAppStore((s) => s.loading)
  if (!loading) return null
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-bg/80 backdrop-blur-sm">
      <div className="flex items-center gap-3 rounded-lg border border-line-strong bg-surface-2 px-5 py-4 shadow-2xl">
        <Loader2 className="size-5 animate-spin text-accent" />
        <div>
          <div className="text-[12.5px] font-medium text-fg">{loading}</div>
          <div className="text-[10.5px] text-dim">Procesando localmente…</div>
        </div>
      </div>
    </div>
  )
}

export function DropOverlay({ visible }: { visible: boolean }) {
  if (!visible) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-[55] flex items-center justify-center bg-bg/70 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-accent/60 bg-surface-2/80 px-16 py-12">
        <FolderOpen className="size-10 text-accent-2" />
        <div className="text-[15px] font-semibold text-fg">Suelta el cliente de Tibia</div>
        <div className="text-[11.5px] text-muted">Carpeta con Tibia.dat + Tibia.spr, o los archivos sueltos</div>
      </div>
    </div>
  )
}
