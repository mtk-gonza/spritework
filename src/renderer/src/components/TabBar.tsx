import { Box, Circle, FolderOpen, Grid3x3, Layers, Settings2, Wrench, X } from 'lucide-react'
import { useAppStore, thingTitle } from '../store/useAppStore'
import { cn } from '../lib/utils'

const ICONS = {
  catalog: Layers,
  sprites: Grid3x3,
  recent: FolderOpen,
  tools: Wrench,
  settings: Settings2,
  thing: Box
}

export function TabBar() {
  const tabs = useAppStore((s) => s.tabs)
  const activeTab = useAppStore((s) => s.activeTab)
  const activateTab = useAppStore((s) => s.activateTab)
  const closeTab = useAppStore((s) => s.closeTab)
  const selection = useAppStore((s) => s.selection)

  return (
    <div className="flex h-9 shrink-0 items-end gap-1 border-b border-line bg-surface px-2 pt-1">
      <div className="scroll-thin flex min-w-0 flex-1 items-end gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const active = tab.id === activeTab
          const Icon = ICONS[tab.kind === 'thing' ? 'thing' : (tab.id as keyof typeof ICONS)] ?? Box
          return (
            <div
              key={tab.id}
              className={cn(
                'group flex h-8 max-w-[220px] shrink-0 items-center gap-1.5 rounded-t-md border border-b-0 px-2.5 text-[11.5px] transition-colors',
                active
                  ? 'border-line bg-surface-2 text-fg'
                  : 'border-transparent bg-transparent text-muted hover:bg-surface-2/60 hover:text-fg'
              )}
            >
              <button className="flex min-w-0 items-center gap-1.5" onClick={() => activateTab(tab.id)}>
                <Icon className={cn('size-3.5 shrink-0', active ? 'text-accent-2' : 'text-dim')} />
                <span className="truncate">
                  {tab.kind === 'thing' ? thingTitle(tab.category as never, tab.thingId) : tab.title}
                </span>
                {tab.kind === 'thing' && selection?.category === tab.category && selection.id === tab.thingId && (
                  <Circle className="size-1.5 fill-accent text-accent" />
                )}
              </button>
              {tab.id !== 'catalog' && tab.id !== 'sprites' && (
                <button
                  onClick={() => closeTab(tab.id)}
                  className="rounded p-0.5 text-dim opacity-0 transition-opacity group-hover:opacity-100 hover:bg-surface-4 hover:text-fg"
                  title="Cerrar pestaña"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
