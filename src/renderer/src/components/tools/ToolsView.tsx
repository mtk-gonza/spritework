import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  Brush,
  CheckCircle2,
  History,
  Package,
  ScanSearch,
  Server,
  Sparkles
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore, type ToolId } from '../../store/useAppStore'
import { RecolorTool } from './RecolorTool'
import { CreateTool } from './CreateTool'
import { ChecksTool } from './ChecksTool'
import { CleanupTool } from './CleanupTool'
import { CompareTool } from './CompareTool'
import { ExportTool } from './ExportTool'
import { ServerTool } from './ServerTool'
import { FindTool } from './FindTool'
import { HistoryTool } from './HistoryTool'
import { SandboxTool } from './SandboxTool'

const TOOLS = [
  { id: 'recolor', label: 'Recolorear', icon: Brush, description: 'Aplica looks listos (oro, fuego, hielo, escamas…) a items, outfits, efectos o missiles.' },
  { id: 'create', label: 'Crear', icon: Sparkles, description: 'Crea items, outfits, efectos y missiles desde PNG, tilesets u hojas de animación.' },
  { id: 'checks', label: 'Chequeos', icon: CheckCircle2, description: 'Busca sprites faltantes, flags contradictorios, problemas de layout y avisos del cliente.' },
  { id: 'cleanup', label: 'Limpieza', icon: Boxes, description: 'Estadísticas del cliente, sprites sin usar y sprites duplicados.' },
  { id: 'compare', label: 'Comparar', icon: ArrowLeftRight, description: 'Abre un segundo cliente, compara DAT/SPR e importa cosas entre versiones.' },
  { id: 'export', label: 'Exportar', icon: Package, description: 'ZIP del cliente, sprites PNG, hojas, GIF/APNG y Tibia.cwm de alta resolución.' },
  { id: 'server', label: 'Servidor', icon: Server, description: 'Lee items.xml, edita nombres y copia flags del servidor al cliente.' },
  { id: 'find', label: 'Buscar', icon: ScanSearch, description: 'Busca sprites por imagen, por similitud, por id o por flag.' },
  { id: 'history', label: 'Historial', icon: History, description: 'Recorre los pasos de edición, salta a cualquier punto y exporta un changelog.' },
  { id: 'sandbox', label: 'Arena', icon: AlertTriangle, description: 'Prueba el cliente: camina con WASD, lanza effects y missiles, cambia día/noche.' }
] as const

export function ToolsView() {
  const tool = useAppStore((s) => s.toolId)
  const setTool = useAppStore((s) => s.setTool)
  const active = TOOLS.find((entry) => entry.id === tool) ?? TOOLS[0]

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-[186px] shrink-0 flex-col border-r border-line bg-surface/60">
        <div className="border-b border-line px-3 py-2.5">
          <div className="text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">Herramientas</div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-dim">Todo lo del editor web, en escritorio.</p>
        </div>
        <div className="scroll-thin flex-1 overflow-auto p-1.5">
          {TOOLS.map((entry) => {
            const Icon = entry.icon
            return (
              <button
                key={entry.id}
                onClick={() => setTool(entry.id)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] transition-colors',
                  entry.id === tool ? 'bg-accent-soft text-fg' : 'text-muted hover:bg-surface-3 hover:text-fg'
                )}
              >
                <Icon className={cn('size-4 shrink-0', entry.id === tool ? 'text-accent-2' : 'text-dim')} />
                {entry.label}
              </button>
            )
          })}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-11 shrink-0 items-center gap-3 border-b border-line bg-surface/70 px-4">
          <active.icon className="size-4 text-accent-2" />
          <span className="text-[13px] font-semibold text-fg">{active.label}</span>
          <span className="truncate text-[11.5px] text-dim">{active.description}</span>
        </header>
        <div className="scroll-thin min-h-0 flex-1 overflow-auto">
          {tool === 'recolor' && <RecolorTool />}
          {tool === 'create' && <CreateTool />}
          {tool === 'checks' && <ChecksTool />}
          {tool === 'cleanup' && <CleanupTool />}
          {tool === 'compare' && <CompareTool />}
          {tool === 'export' && <ExportTool />}
          {tool === 'server' && <ServerTool />}
          {tool === 'find' && <FindTool />}
          {tool === 'history' && <HistoryTool />}
          {tool === 'sandbox' && <SandboxTool />}
        </div>
      </section>
    </div>
  )
}
