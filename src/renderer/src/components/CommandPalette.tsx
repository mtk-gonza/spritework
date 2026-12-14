import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  Boxes,
  Brush,
  CheckCircle2,
  Download,
  FilePlus2,
  FolderOpen,
  Grid3x3,
  History,
  Layers,
  Package,
  Redo2,
  Save,
  ScanSearch,
  Search,
  Server,
  Settings2,
  Sparkles,
  Undo2,
  Upload,
  Wrench
} from 'lucide-react'
import { useAppStore, type ToolId } from '../store/useAppStore'
import { Kbd } from './ui'
import { cn } from '../lib/utils'
import { FLAG_INFO, FLAG_NAMES, type FlagName } from '@shared/tibia/core/index.ts'

function parseRanges(input: string): number[] {
  const out: number[] = []
  for (const part of input.split(/[;,\s]+/)) {
    if (!part) continue
    const match = /^(\d+)(?:-(\d+))?$/.exec(part)
    if (!match) continue
    const from = Number(match[1])
    const to = match[2] ? Number(match[2]) : from
    if (to < from || to - from > 5000) continue
    for (let id = from; id <= to; id++) out.push(id)
    if (out.length > 5000) break
  }
  return [...new Set(out)].slice(0, 5000)
}

function normalizeFlagName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function resolveFlag(value: string): FlagName | undefined {
  const target = normalizeFlagName(value)
  return FLAG_NAMES.find(
    (name) => normalizeFlagName(name) === target || normalizeFlagName(FLAG_INFO[name].label) === target,
  )
}

function defaultValue(flag: FlagName): unknown {
  const info = FLAG_INFO[flag]
  if (info.kind === 'bool') return true
  if (info.kind === 'u16') return flag === 'ground' ? 100 : flag === 'minimap' ? 0 : 1
  if (info.kind === 'light') return { level: 6, color: 215 }
  if (info.kind === 'offset') return { x: 8, y: 8 }
  return undefined
}

/** Text commands for editing many items at once, e.g. `set stackable on 100-120, 305`. */
function buildDslCommand(query: string, state: ReturnType<typeof useAppStore.getState>): Command | null {
  const text = query.trim()
  if (!text) return null

  let match = /^(?:select|seleccionar)\s+(.+)$/i.exec(text)
  if (match) {
    const ids = parseRanges(match[1])
    if (!ids.length || !state.project) return null
    return {
      id: 'dsl-select',
      label: `Seleccionar ${ids.length} elemento(s)`,
      hint: 'comando',
      icon: Layers,
      run: () => {
        state.selectThing(state.category, ids[0], false)
        state.setMulti(ids)
      }
    }
  }

  match = /^(?:go\s+to|ir\s+a|goto)\s+(\d+)$/i.exec(text)
  if (match) {
    const id = Number(match[1])
    return {
      id: 'dsl-goto',
      label: `Ir a ${state.category} ${id}`,
      hint: 'comando',
      icon: Search,
      run: () => state.focusThing(state.category, id)
    }
  }

  match = /^(set|unset|activar|desactivar)\s+([^\s]+)(?:\s+(?:on|en)\s+(.+))?$/i.exec(text)
  if (!match) return null
  const enable = /^(set|activar)$/i.test(match[1])
  const flag = resolveFlag(match[2])
  if (!flag) return null
  const ids = match[3] ? parseRanges(match[3]) : []
  if (match[3] && !ids.length) return null
  const value = defaultValue(flag)
  if (value === undefined) return null
  const targets = ids.length ? ids : state.multiIds.length ? state.multiIds : state.selection ? [state.selection.id] : []
  if (!targets.length) {
    return {
      id: 'dsl-no-targets',
      label: 'Selecciona elementos o indica ids (ej. 100-120, 305)',
      hint: 'comando',
      icon: Layers,
      run: () => state.notify('Escribe los ids: set stackable on 100-120, 305', 'error')
    }
  }
  const label = `${enable ? 'Activar' : 'Desactivar'} ${FLAG_INFO[flag].label} en ${targets.length} elemento(s)`
  return {
    id: 'dsl-flag',
    label,
    hint: 'comando',
    icon: Layers,
    run: () =>
      state.bulkMutate(label, (thing) => {
        if (enable) (thing.flags as Record<string, unknown>)[flag] = value
        else delete (thing.flags as Record<string, unknown>)[flag]
      }, ids.length ? ids : undefined)
  }
}

interface Command {
  id: string
  label: string
  hint?: string
  icon: React.ComponentType<{ className?: string }>
  keys?: string
  run: () => void
}

const TOOL_COMMANDS: Array<{ id: ToolId; label: string; icon: Command['icon'] }> = [
  { id: 'recolor', label: 'Herramienta: Recolorear', icon: Brush },
  { id: 'create', label: 'Herramienta: Crear desde imágenes', icon: Sparkles },
  { id: 'checks', label: 'Herramienta: Chequeos del cliente', icon: CheckCircle2 },
  { id: 'cleanup', label: 'Herramienta: Limpieza y estadísticas', icon: Boxes },
  { id: 'compare', label: 'Herramienta: Comparar clientes', icon: ArrowLeftRight },
  { id: 'export', label: 'Herramienta: Exportar', icon: Package },
  { id: 'server', label: 'Herramienta: Servidor (items.xml)', icon: Server },
  { id: 'find', label: 'Herramienta: Buscar por imagen / flag', icon: ScanSearch },
  { id: 'history', label: 'Herramienta: Historial', icon: History },
  { id: 'sandbox', label: 'Herramienta: Arena (probar cliente)', icon: Wrench }
]

export function CommandPalette() {
  const open = useAppStore((s) => s.paletteOpen)
  const setOpen = useAppStore((s) => s.setPalette)
  const store = useAppStore
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const commands = useMemo<Command[]>(() => {
    const state = store.getState()
    return [
      { id: 'open', label: 'Abrir cliente…', keys: 'Ctrl O', icon: FolderOpen, run: () => void state.openClientDialog() },
      { id: 'save', label: 'Guardar cliente', keys: 'Ctrl S', icon: Save, run: () => void state.save() },
      { id: 'saveAs', label: 'Guardar como / convertir…', keys: 'Ctrl Shift S', icon: FilePlus2, run: () => state.setSaveAsOpen(true) },
      { id: 'exportSprites', label: 'Exportar todos los sprites a PNG', icon: Download, run: () => void state.exportAllSprites() },
      { id: 'importSprites', label: 'Importar imágenes como sprites', keys: 'Ctrl I', icon: Upload, run: async () => {
        const result = await window.api.dialog.openImages()
        if (!result.canceled) await state.importSprites(result.files)
      } },
      { id: 'close', label: 'Cerrar cliente', icon: FilePlus2, run: () => state.closeClient() },
      { id: 'items', label: 'Ir a Items', icon: Layers, run: () => state.setCategory('item') },
      { id: 'outfits', label: 'Ir a Outfits', icon: Layers, run: () => state.setCategory('outfit') },
      { id: 'effects', label: 'Ir a Efectos', icon: Sparkles, run: () => state.setCategory('effect') },
      { id: 'missiles', label: 'Ir a Missiles', icon: Layers, run: () => state.setCategory('missile') },
      { id: 'sprites', label: 'Ir a la biblioteca de sprites', icon: Grid3x3, run: () => state.setRail('sprites') },
      { id: 'undo', label: 'Deshacer', keys: 'Ctrl Z', icon: Undo2, run: () => state.undo() },
      { id: 'redo', label: 'Rehacer', keys: 'Ctrl Shift Z', icon: Redo2, run: () => state.redo() },
      ...TOOL_COMMANDS.map((entry) => ({
        id: `tool-${entry.id}`,
        label: entry.label,
        icon: entry.icon,
        run: () => state.openTool(entry.id)
      })),
      { id: 'exportZip', label: 'Exportar cliente completo (.zip)', icon: Package, run: () => void state.exportClientZip() },
      { id: 'exportAll', label: 'Exportar todos los sprites a PNG', icon: Download, run: () => void state.exportAllSprites() },
      { id: 'openXml', label: 'Abrir items.xml del servidor', icon: Server, run: () => void state.openItemsXml() },
      { id: 'compare', label: 'Comparar con otro cliente…', icon: ArrowLeftRight, run: () => void state.openCompareDialog() },
      { id: 'undoCleanup', label: 'Fusionar sprites duplicados', icon: Boxes, run: () => state.mergeDuplicateSprites() },
      { id: 'unused', label: 'Eliminar sprites sin usar', icon: Boxes, run: () => state.removeUnusedSprites() },
      { id: 'theme', label: 'Cambiar tema claro/oscuro', icon: Settings2, run: () => state.setTheme(state.theme === 'dark' ? 'light' : 'dark') },
      { id: 'settings', label: 'Abrir ajustes', icon: Settings2, run: () => state.setRail('settings') }
    ]
  }, [store, open])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const dsl = buildDslCommand(query, store.getState())
    const list = !q ? commands : commands.filter((command) => command.label.toLowerCase().includes(q))
    return dsl ? [dsl, ...list] : list
  }, [commands, query, store])

  useEffect(() => {
    if (open) {
      setQuery('')
      setIndex(0)
      setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [open])

  useEffect(() => setIndex(0), [query])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setIndex((i) => Math.min(filtered.length - 1, i + 1))
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setIndex((i) => Math.max(0, i - 1))
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        filtered[index]?.run()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, filtered, index, setOpen])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-6 pt-[12vh] backdrop-blur-sm" onMouseDown={() => setOpen(false)}>
      <div
        className="animate-in w-full max-w-xl overflow-hidden rounded-xl border border-line-strong bg-surface-2 shadow-2xl shadow-black/60"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search className="size-4 text-dim" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Escribe un comando…"
            className="h-11 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-dim"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div className="scroll-thin max-h-[340px] overflow-auto p-1.5">
          {filtered.map((command, i) => {
            const Icon = command.icon
            return (
              <button
                key={command.id}
                onMouseEnter={() => setIndex(i)}
                onClick={() => {
                  command.run()
                  setOpen(false)
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[12.5px] transition-colors',
                  i === index ? 'bg-accent-soft text-fg' : 'text-muted hover:bg-surface-3'
                )}
              >
                <Icon className={cn('size-4 shrink-0', i === index ? 'text-accent-2' : 'text-dim')} />
                <span className="flex-1 truncate">{command.label}</span>
                {command.keys && <Kbd>{command.keys}</Kbd>}
              </button>
            )
          })}
          {filtered.length === 0 && <p className="px-3 py-6 text-center text-[12px] text-dim">Ningún comando coincide.</p>}
        </div>
      </div>
    </div>
  )
}
