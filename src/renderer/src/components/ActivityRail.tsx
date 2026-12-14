import { Grid3x3, History, Layers, Settings, Wrench } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { cn } from '../lib/utils'

const ITEMS = [
  { id: 'catalog', label: 'Catálogo', icon: Layers },
  { id: 'sprites', label: 'Sprites', icon: Grid3x3 },
  { id: 'tools', label: 'Herramientas (recolorear, comparar, exportar…)', icon: Wrench },
  { id: 'recent', label: 'Clientes recientes', icon: History }
] as const

export function ActivityRail() {
  const rail = useAppStore((s) => s.rail)
  const setRail = useAppStore((s) => s.setRail)
  const setAbout = useAppStore((s) => s.setAbout)

  return (
    <nav className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-line bg-surface py-2">
      {ITEMS.map((item) => {
        const Icon = item.icon
        const active = rail === item.id
        return (
          <button
            key={item.id}
            title={item.label}
            aria-label={item.label}
            onClick={() => setRail(item.id)}
            className={cn(
              'group relative flex size-11 items-center justify-center rounded-lg text-dim transition-colors hover:bg-surface-3 hover:text-fg',
              active && 'bg-surface-3 text-accent-2'
            )}
          >
            <span
              className={cn(
                'absolute left-0 h-5 w-[2px] rounded-r bg-accent opacity-0 transition-opacity',
                active && 'opacity-100'
              )}
            />
            <Icon className="size-[19px]" />
          </button>
        )
      })}
      <div className="mt-auto flex flex-col items-center gap-1">
        <button
          title="Ajustes"
          aria-label="Ajustes"
          onClick={() => setRail('settings')}
          className={cn(
            'flex size-11 items-center justify-center rounded-lg text-dim transition-colors hover:bg-surface-3 hover:text-fg',
            rail === 'settings' && 'bg-surface-3 text-accent-2'
          )}
        >
          <Settings className="size-[19px]" />
        </button>
        <button
          title="Acerca de Spritework Desktop"
          aria-label="Acerca de"
          onClick={() => setAbout(true)}
          className="mb-1 flex size-11 items-center justify-center rounded-lg text-dim transition-colors hover:bg-surface-3 hover:text-fg"
        >
          <span className="gradient-brand flex size-6 items-center justify-center rounded-md text-[11px] font-bold text-white">S</span>
        </button>
      </div>
    </nav>
  )
}
