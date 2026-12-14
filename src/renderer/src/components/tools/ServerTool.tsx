import { useMemo, useState } from 'react'
import { Database, FileSpreadsheet, FolderOpen, PlusCircle, Save, Server, Trash2, Upload } from 'lucide-react'
import { itemAttribute } from '@shared/tibia/core/index.ts'
import { clientIdsMissingFromOtb, clientIdsUnknownToClient } from '@shared/tibia/otb/otb.ts'
import { useAppStore } from '../../store/useAppStore'
import { Badge, Button, Field, NumberInput, Section, TextInput } from '../ui'

export function ServerTool() {
  const project = useAppStore((s) => s.project)
  const itemXml = useAppStore((s) => s.itemXml)
  const itemXmlPath = useAppStore((s) => s.itemXmlPath)
  const itemNames = useAppStore((s) => s.itemNames)
  const openItemsXml = useAppStore((s) => s.openItemsXml)
  const saveItemsXml = useAppStore((s) => s.saveItemsXml)
  const otb = useAppStore((s) => s.otb)
  const otbPath = useAppStore((s) => s.otbPath)
  const openOtb = useAppStore((s) => s.openOtb)
  const saveOtb = useAppStore((s) => s.saveOtb)
  const addMissingServerItems = useAppStore((s) => s.addMissingServerItems)
  const setServerItemName = useAppStore((s) => s.setServerItemName)
  const addServerItem = useAppStore((s) => s.addServerItem)
  const removeServerItem = useAppStore((s) => s.removeServerItem)
  const applyServerFlags = useAppStore((s) => s.applyServerFlags)
  const notify = useAppStore((s) => s.notify)
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [newId, setNewId] = useState(100)
  const [newName, setNewName] = useState('')

  const coverage = useMemo(() => {
    if (!project || !itemXml) return null
    let missingInServer = 0
    let missingInClient = 0
    let named = 0
    const clientIds = new Set(project.list('item').map((thing) => thing.id))
    for (const thing of project.list('item')) if (!itemXml.byId.has(thing.id)) missingInServer++
    for (const [id] of itemXml.byId) if (!clientIds.has(id)) missingInClient++
    for (const id of clientIds) if (itemNames[id]) named++
    return { missingInServer, missingInClient, named, clientIds: clientIds.size }
  }, [project, itemXml, itemNames])

  const entries = useMemo(() => {
    if (!itemXml) return []
    const q = query.trim().toLowerCase()
    const filtered = q
      ? itemXml.items.filter(
          (item) =>
            String(item.id).includes(q) ||
            (item.name ?? '').toLowerCase().includes(q) ||
            (item.toId ? String(item.toId).includes(q) : false)
        )
      : itemXml.items
    return showAll ? filtered : filtered.slice(0, 250)
  }, [itemXml, query, showAll])

  const otbStats = useMemo(() => {
    if (!project || !otb) return null
    const clientIds = project.list('item').map((thing) => thing.id)
    const missing = clientIdsMissingFromOtb(otb, clientIds).length
    const unknown = clientIdsUnknownToClient(otb, clientIds).length
    return { total: otb.items.length, missing, unknown, mapped: clientIds.length - missing }
  }, [project, otb])

  if (!project) return null

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5">
        <Database className="size-4 text-accent-2" />
        <span className="text-[12px] font-medium text-fg">
          {otb
            ? `${otb.items.length.toLocaleString('es')} items · OTB ${otb.version.major}.${otb.version.minor}.${otb.version.build}`
            : 'Sin items.otb'}
        </span>
        {otb && <Badge tone="accent">{otb.version.description || 'items.otb'}</Badge>}
        <span className="truncate text-[10.5px] text-dim">{otbPath ?? 'Abre items.otb para mapear ids de servidor y cliente'}</span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={() => void openOtb()}>
            <FolderOpen className="size-3.5" /> Abrir OTB
          </Button>
          <Button size="sm" disabled={!otb} onClick={() => void saveOtb()}>
            <Save className="size-3.5" /> Guardar OTB
          </Button>
          <Button
            size="sm"
            variant="subtle"
            disabled={!otb || !otbStats || !otbStats.missing}
            onClick={() => addMissingServerItems()}
          >
            <PlusCircle className="size-3.5" /> Añadir faltantes ({otbStats?.missing ?? 0})
          </Button>
        </div>
      </div>

      {otbStats && (
        <div className="grid gap-2 sm:grid-cols-4">
          <Card label="Items en OTB" value={otbStats.total} />
          <Card label="Mapeados" value={otbStats.mapped} tone="good" />
          <Card label="Faltan en OTB" value={otbStats.missing} tone={otbStats.missing ? 'warn' : undefined} />
          <Card label="Sobran en OTB" value={otbStats.unknown} tone={otbStats.unknown ? 'warn' : undefined} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5">
        <FileSpreadsheet className="size-4 text-accent-2" />
        <span className="text-[12px] font-medium text-fg">{itemXml ? `${itemXml.items.length} entradas` : 'Sin items.xml'}</span>
        {itemXml && <Badge tone="accent">{itemXml.ranges} rangos</Badge>}
        <span className="truncate text-[10.5px] text-dim">{itemXmlPath ?? 'Abre el items.xml del servidor para nombres y flags'}</span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={() => void openItemsXml()}>
            <FolderOpen className="size-3.5" /> Abrir
          </Button>
          <Button size="sm" disabled={!itemXml} onClick={() => void saveItemsXml()}>
            <Save className="size-3.5" /> Guardar
          </Button>
          <Button size="sm" variant="subtle" disabled={!itemXml} onClick={applyServerFlags}>
            <Upload className="size-3.5" /> Copiar flags al cliente
          </Button>
        </div>
      </div>

      {coverage && (
        <div className="grid gap-2 sm:grid-cols-4">
          <Card label="Items en cliente" value={coverage.clientIds} />
          <Card label="Con nombre" value={coverage.named} tone="good" />
          <Card label="Faltan en items.xml" value={coverage.missingInServer} tone={coverage.missingInServer ? 'warn' : undefined} />
          <Card label="Sobran en items.xml" value={coverage.missingInClient} tone={coverage.missingInClient ? 'warn' : undefined} />
        </div>
      )}

      {!itemXml ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line-strong bg-surface/40 p-8 text-center">
          <Server className="size-8 text-dim" />
          <div>
            <h3 className="text-[13px] font-semibold text-fg">Conecta el servidor</h3>
            <p className="mt-1 max-w-md text-[11px] leading-relaxed text-muted">
              Carga el <span className="font-mono">items.xml</span> de tu servidor para ver los nombres reales de los items,
              buscarlos por nombre y copiar flags como suelo, contenedor, bloques y pickupable al DAT.
            </p>
          </div>
          <Button variant="primary" onClick={() => void openItemsXml()}>
            <FolderOpen className="size-4" /> Abrir items.xml…
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[220px] flex-1">
              <Field label="Buscar">
                <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Id, nombre o rango…" className="h-8" />
              </Field>
            </div>
            <Badge>{entries.length} mostrados</Badge>
            <Button size="sm" variant="ghost" onClick={() => setShowAll((value) => !value)}>
              {showAll ? 'Limitar a 250' : 'Mostrar todos'}
            </Button>
          </div>

          <div className="flex flex-wrap items-end gap-2 rounded-lg border border-line bg-surface-2 p-2.5">
            <div className="w-28">
              <Field label="Nuevo item">
                <NumberInput value={newId} min={100} onChange={setNewId} className="h-8" />
              </Field>
            </div>
            <div className="min-w-[180px] flex-1">
              <Field label="Nombre">
                <TextInput value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="nombre del item" className="h-8" />
              </Field>
            </div>
            <Button
              size="sm"
              onClick={() => {
                if (!newName.trim()) {
                  notify('Escribe un nombre para el item', 'error')
                  return
                }
                addServerItem(newId, newName.trim())
                setNewName('')
                setNewId((value) => value + 1)
              }}
            >
              Añadir / renombrar
            </Button>
          </div>

          <div className="overflow-hidden rounded-lg border border-line">
            <div className="grid grid-cols-[80px_1fr_120px] border-b border-line bg-surface-2 px-3 py-2 text-[10px] font-semibold tracking-wide text-dim uppercase">
              <span>Id</span>
              <span>Nombre</span>
              <span>Flags XML</span>
            </div>
            <div className="scroll-thin max-h-[520px] overflow-auto">
              {entries.map((item) => (
                <ServerRow
                  key={`${item.id}-${item.toId ?? ''}`}
                  id={item.id}
                  toId={item.toId}
                  name={item.name ?? ''}
                  type={itemAttribute(item, 'type') ?? ''}
                  onChange={(value) => {
                    const target = item.fromId && item.toId ? item.fromId : item.id
                    setServerItemName(target, value)
                  }}
                  onRemove={() => removeServerItem(item.fromId && item.toId ? item.fromId : item.id)}
                />
              ))}
              {!entries.length && <p className="px-3 py-8 text-center text-[11px] text-dim">Sin entradas que coincidan.</p>}
            </div>
          </div>
        </>
      )}

      <Section title="Qué se puede copiar">
        <p className="text-[11px] leading-relaxed text-muted">
          Se importan al DAT: suelo y velocidad, contenedor, fluid container, multi-uso, escribible, bloques (solid/projectile/
          pathfind), pickupable, floor change, cargas y rotable. Los nombres se aplican a la búsqueda del catálogo al instante.
        </p>
      </Section>
    </div>
  )
}

function ServerRow({
  id,
  toId,
  name,
  type,
  onChange,
  onRemove
}: {
  id: number
  toId?: number
  name: string
  type: string
  onChange: (name: string) => void
  onRemove: () => void
}) {
  const [value, setValue] = useState(name)
  return (
    <div className="grid grid-cols-[80px_1fr_120px] items-center gap-2 border-b border-line/60 px-3 py-1.5 text-[11.5px] last:border-b-0">
      <span className="font-mono text-[10.5px] text-muted">
        {id}
        {toId ? `–${toId}` : ''}
      </span>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => {
          if (value !== name) onChange(value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur()
          }
        }}
        className="focus-ring h-7 rounded border border-transparent bg-transparent px-1.5 text-fg hover:border-line focus:border-accent/60 focus:bg-surface"
      />
      <div className="flex items-center gap-1">
        {type && <Badge tone="accent">{type}</Badge>}
        <button
          onClick={onRemove}
          title="Eliminar entrada"
          className="ml-auto rounded p-1 text-dim transition-colors hover:bg-bad/10 hover:text-bad"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

function Card({ label, value, tone }: { label: string; value: number; tone?: 'good' | 'warn' }) {
  const color = tone === 'good' ? 'text-good' : tone === 'warn' ? 'text-warn' : 'text-fg'
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2">
      <div className="text-[10px] font-semibold tracking-wide text-dim uppercase">{label}</div>
      <div className={`mt-0.5 font-mono text-lg font-semibold ${color}`}>{value.toLocaleString('es')}</div>
    </div>
  )
}
