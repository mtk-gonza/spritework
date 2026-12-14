import { FolderOpen, History, Layers, MousePointerClick, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { Button, Badge, IconButton } from './ui'
import { formatBytes } from '../lib/utils'

const FEATURES = [
  { icon: Layers, title: 'Items, outfits, efectos y missiles', text: 'Catálogo completo con flags, animaciones y frame groups por versión.' },
  { icon: MousePointerClick, title: 'Editor de sprites', text: 'Lápiz, borrador, relleno, cuentagotas y transformaciones sobre lienzo 32×32.' },
  { icon: Sparkles, title: 'Previsualización animada', text: 'Direcciones, capas, patrones y colores de outfit en tiempo real.' },
  { icon: ShieldCheck, title: 'Guardado seguro', text: 'Backup automático de Tibia.dat y Tibia.spr antes de cada escritura.' }
]

export function Welcome() {
  const openClientDialog = useAppStore((s) => s.openClientDialog)
  const openClient = useAppStore((s) => s.openClient)
  const recent = useAppStore((s) => s.recent)
  const loadRecent = useAppStore((s) => s.loadRecent)

  return (
    <div className="scroll-thin h-full overflow-auto">
      <div className="mx-auto flex max-w-4xl flex-col gap-8 px-8 py-12">
        <div className="flex flex-col items-start gap-5">
          <Badge tone="accent">Tibia 7.10 → 15.x</Badge>
          <h1 className="max-w-2xl text-[34px] leading-[1.1] font-semibold tracking-tight text-fg">
            Tu cliente de Tibia, <span className="gradient-brand bg-clip-text text-transparent">en el escritorio</span>.
          </h1>
          <p className="max-w-xl text-[13.5px] leading-relaxed text-muted">
            Abre una carpeta con <span className="font-mono text-fg">Tibia.dat</span> y{' '}
            <span className="font-mono text-fg">Tibia.spr</span> para editar sprites, items, outfits, efectos y missiles.
            Todo se procesa localmente: nada se sube a internet.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => void openClientDialog()}>
              <FolderOpen className="size-4" />
              Abrir cliente
            </Button>
            <span className="text-[11.5px] text-dim">
              o arrastra la carpeta del cliente a la ventana
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon
            return (
              <div key={feature.title} className="rounded-lg border border-line bg-surface-2/60 p-4">
                <Icon className="mb-2.5 size-4 text-accent-2" />
                <div className="text-[12.5px] font-semibold text-fg">{feature.title}</div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{feature.text}</p>
              </div>
            )
          })}
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">
            <History className="size-3.5" />
            Clientes recientes
          </div>
          {recent.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line bg-surface/50 px-4 py-6 text-center text-[12px] text-dim">
              Todavía no has abierto ningún cliente.
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {recent.map((entry) => (
                <div
                  key={entry.path}
                  className="group flex items-center gap-3 rounded-lg border border-line bg-surface-2/60 px-3 py-2.5 transition-colors hover:border-line-strong hover:bg-surface-3"
                >
                  <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => void openClient(entry.path)}>
                    <span className="gradient-brand flex size-8 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white">
                      {entry.label.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[12.5px] font-medium text-fg">{entry.label}</span>
                      <span className="block truncate font-mono text-[10.5px] text-dim">{entry.path}</span>
                    </span>
                  </button>
                  {entry.version && <Badge>{entry.version}</Badge>}
                  <IconButton
                    label="Quitar de recientes"
                    className="opacity-0 group-hover:opacity-100"
                    onClick={() => void window.api.recent.remove(entry.path).then(loadRecent)}
                  >
                    <Trash2 className="size-3.5" />
                  </IconButton>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line pt-4 text-[10.5px] text-dim">
          <span>Spritework Desktop · proyecto local</span>
          <span>No incluye ni distribuye archivos de Tibia (© CipSoft GmbH)</span>
        </div>
      </div>
    </div>
  )
}
