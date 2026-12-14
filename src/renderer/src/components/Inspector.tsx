import { useMemo, useState } from 'react'
import { Download, ExternalLink, Search, SlidersHorizontal } from 'lucide-react'
import {
  DAT_FORMATS,
  FLAG_INFO,
  flagInfo,
  resizeFrameGroup,
  type FlagName,
  type FrameGroup,
  type ThingCategory,
  type ThingFlags
} from '@shared/tibia/core/index.ts'
import { useAppStore, thingTitle, useAppStore as store } from '../store/useAppStore'
import { Badge, Button, Checkbox, Field, IconButton, NumberInput, Section, TextInput } from './ui'
import { ThingThumb } from './thumbs'
import { cn } from '../lib/utils'

type InspectorTab = 'props' | 'flags'

function Infos({ thing }: { thing: { flags: ThingFlags } }) {
  const entries = Object.entries(thing.flags).filter(([, v]) => v !== undefined && v !== null)
  if (!entries.length) return <p className="px-1 text-[11px] text-dim">Sin flags activos.</p>
  return (
    <div className="flex flex-wrap gap-1">
      {entries.map(([key, value]) => (
        <span key={key} className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-muted">
          {FLAG_INFO[key as FlagName]?.label ?? key}
          {typeof value === 'number' ? `: ${value}` : ''}
        </span>
      ))}
    </div>
  )
}

function FlagEditor({
  flag,
  value,
  onChange
}: {
  flag: FlagName
  value: unknown
  onChange: (value: unknown) => void
}) {
  const info = flagInfo(flag)
  if (info.kind === 'bool') {
    return <Checkbox label={info.label} checked={value === true} onChange={(v) => onChange(v ? true : undefined)} />
  }
  if (info.kind === 'u16') {
    const enabled = typeof value === 'number'
    return (
      <div className="rounded-md px-1.5 py-1.5 hover:bg-surface-3">
        <Checkbox
          label={info.label}
          checked={enabled}
          onChange={(v) => onChange(v ? 0 : undefined)}
          hint={enabled ? String(value) : undefined}
        />
        {enabled && (
          <div className="mt-1 flex items-center gap-2 pl-6">
            <span className="text-[10.5px] text-dim">{info.valueLabel ?? 'Valor'}</span>
            <NumberInput value={value as number} onChange={(v) => onChange(v)} className="h-7 w-24" />
          </div>
        )}
      </div>
    )
  }
  if (info.kind === 'light') {
    const light = value as { level: number; color: number } | undefined
    return (
      <div className="rounded-md px-1.5 py-1.5 hover:bg-surface-3">
        <Checkbox label={info.label} checked={!!light} onChange={(v) => onChange(v ? { level: 6, color: 215 } : undefined)} />
        {light && (
          <div className="mt-1 grid grid-cols-2 gap-2 pl-6">
            <Field label="Nivel">
              <NumberInput value={light.level} min={0} onChange={(level) => onChange({ ...light, level })} className="h-7" />
            </Field>
            <Field label="Color">
              <NumberInput value={light.color} min={0} onChange={(color) => onChange({ ...light, color })} className="h-7" />
            </Field>
          </div>
        )}
      </div>
    )
  }
  if (info.kind === 'offset') {
    const offset = value as { x: number; y: number } | undefined
    return (
      <div className="rounded-md px-1.5 py-1.5 hover:bg-surface-3">
        <Checkbox label={info.label} checked={!!offset} onChange={(v) => onChange(v ? { x: 8, y: 8 } : undefined)} />
        {offset && (
          <div className="mt-1 grid grid-cols-2 gap-2 pl-6">
            <Field label="X">
              <NumberInput value={offset.x} onChange={(x) => onChange({ ...offset, x })} className="h-7" />
            </Field>
            <Field label="Y">
              <NumberInput value={offset.y} onChange={(y) => onChange({ ...offset, y })} className="h-7" />
            </Field>
          </div>
        )}
      </div>
    )
  }
  const market = value as ThingFlags['market']
  return (
    <div className="rounded-md px-1.5 py-1.5 hover:bg-surface-3">
      <Checkbox
        label={info.label}
        checked={!!market}
        onChange={(v) =>
          onChange(
            v
              ? { category: 0, tradeAs: 0, showAs: 0, name: '', restrictVocation: 0, requiredLevel: 0 }
              : undefined
          )
        }
      />
      {market && (
        <div className="mt-2 flex flex-col gap-2 pl-6">
          <Field label="Nombre">
            <TextInput value={market.name} onChange={(e) => onChange({ ...market, name: e.target.value })} className="h-7" />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Categoría">
              <NumberInput value={market.category} onChange={(category) => onChange({ ...market, category })} className="h-7" />
            </Field>
            <Field label="Trade as">
              <NumberInput value={market.tradeAs} onChange={(tradeAs) => onChange({ ...market, tradeAs })} className="h-7" />
            </Field>
            <Field label="Show as">
              <NumberInput value={market.showAs} onChange={(showAs) => onChange({ ...market, showAs })} className="h-7" />
            </Field>
            <Field label="Nivel requerido">
              <NumberInput
                value={market.requiredLevel}
                onChange={(requiredLevel) => onChange({ ...market, requiredLevel })}
                className="h-7"
              />
            </Field>
            <Field label="Restricción voc.">
              <NumberInput
                value={market.restrictVocation}
                onChange={(restrictVocation) => onChange({ ...market, restrictVocation })}
                className="h-7"
              />
            </Field>
          </div>
        </div>
      )}
    </div>
  )
}

export function Inspector() {
  const project = useAppStore((s) => s.project)
  const revision = useAppStore((s) => s.revision)
  const selection = useAppStore((s) => s.selection)
  const selectThing = useAppStore((s) => s.selectThing)
  const mutateThing = useAppStore((s) => s.mutateThing)
  const exportThing = useAppStore((s) => s.exportThing)
  const [tab, setTab] = useState<InspectorTab>('props')
  const [flagFilter, setFlagFilter] = useState('')
  const [groupIndex, setGroupIndex] = useState(0)

  const thing = project && selection ? project.get(selection.category, selection.id) : undefined
  const availableFlags = useMemo(() => {
    if (!project) return [] as FlagName[]
    return DAT_FORMATS[project.features.datFormat].codes.map(([, name]) => name)
  }, [project, revision])

  const filteredFlags = useMemo(() => {
    const q = flagFilter.trim().toLowerCase()
    if (!q) return availableFlags
    return availableFlags.filter((name) => (FLAG_INFO[name]?.label ?? name).toLowerCase().includes(q) || name.toLowerCase().includes(q))
  }, [availableFlags, flagFilter])

  if (!project || !selection || !thing) return null

  const group = thing.groups[Math.min(groupIndex, thing.groups.length - 1)] ?? thing.groups[0]

  const updateGroup = (dims: Partial<FrameGroup>) => {
    mutateThing('Ajustar frame group', (t) => {
      const index = Math.min(groupIndex, t.groups.length - 1)
      t.groups[index] = resizeFrameGroup(t.groups[index], dims)
    })
  }

  const setFlag = (flag: FlagName, value: unknown) => {
    mutateThing(`Flag ${FLAG_INFO[flag]?.label ?? flag}`, (t) => {
      if (value === undefined) delete (t.flags as Record<string, unknown>)[flag]
      else (t.flags as Record<string, unknown>)[flag] = value
    })
  }

  return (
    <aside className="flex w-[318px] shrink-0 flex-col border-l border-line bg-surface">
      <div className="flex items-center gap-3 border-b border-line px-3 py-2.5">
        <div className="checker flex size-11 items-center justify-center rounded-md border border-line-strong">
          <ThingThumb thing={thing} maxSize={44} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-semibold text-fg">{thingTitle(selection.category, selection.id)}</div>
          <div className="truncate text-[10.5px] text-dim">
            {thing.flags.market?.name || `${selection.category} · id ${selection.id}`}
          </div>
        </div>
        <IconButton label="Exportar PNG" onClick={() => void exportThing(selection.category, selection.id)}>
          <Download className="size-4" />
        </IconButton>
        <IconButton label="Abrir editor" onClick={() => selectThing(selection.category, selection.id, true)}>
          <ExternalLink className="size-4" />
        </IconButton>
      </div>

      <div className="flex h-8 shrink-0 items-center gap-1 border-b border-line px-2">
        {(
          [
            ['props', 'Propiedades'],
            ['flags', 'Flags']
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={cn(
              'h-6 rounded px-2 text-[11.5px] font-medium transition-colors',
              tab === id ? 'bg-surface-3 text-fg' : 'text-muted hover:text-fg'
            )}
          >
            {label}
          </button>
        ))}
        <Badge tone="accent">{project.features.datFormat}</Badge>
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-auto">
        {tab === 'props' ? (
          <>
            <Section title="Sistema">
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-md border border-line bg-surface px-2 py-1.5">
                  <div className="text-dim">Categoría</div>
                  <div className="mt-0.5 font-medium text-fg">{selection.category}</div>
                </div>
                <div className="rounded-md border border-line bg-surface px-2 py-1.5">
                  <div className="text-dim">Frame groups</div>
                  <div className="mt-0.5 font-medium text-fg">{thing.groups.length}</div>
                </div>
              </div>
            </Section>

            <Section title="Frame group">
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <Field label="Grupo">
                    <select
                      value={groupIndex}
                      onChange={(e) => setGroupIndex(Number(e.target.value))}
                      className="focus-ring h-8 w-full rounded-md border border-line bg-surface px-2.5 text-[12px]"
                    >
                      {thing.groups.map((g, i) => (
                        <option key={i} value={i}>
                          {i} · {g.frames > 1 ? 'animado' : 'estático'}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Badge>{group.sprites.length} sprites</Badge>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <Field label="Ancho" hint="tiles">
                  <NumberInput value={group.width} min={1} max={8} onChange={(width) => updateGroup({ width })} className="h-7" />
                </Field>
                <Field label="Alto" hint="tiles">
                  <NumberInput value={group.height} min={1} max={8} onChange={(height) => updateGroup({ height })} className="h-7" />
                </Field>
                <Field label="Capas">
                  <NumberInput value={group.layers} min={1} max={4} onChange={(layers) => updateGroup({ layers })} className="h-7" />
                </Field>
                <Field label="Patrón X">
                  <NumberInput value={group.patternX} min={1} max={64} onChange={(patternX) => updateGroup({ patternX })} className="h-7" />
                </Field>
                <Field label="Patrón Y">
                  <NumberInput value={group.patternY} min={1} max={64} onChange={(patternY) => updateGroup({ patternY })} className="h-7" />
                </Field>
                <Field label="Patrón Z">
                  <NumberInput value={group.patternZ} min={1} max={64} onChange={(patternZ) => updateGroup({ patternZ })} className="h-7" />
                </Field>
                <Field label="Frames">
                  <NumberInput value={group.frames} min={1} max={64} onChange={(frames) => updateGroup({ frames })} className="h-7" />
                </Field>
                <Field label="Exact size">
                  <NumberInput
                    value={group.exactSize}
                    min={0}
                    max={255}
                    onChange={(exactSize) => updateGroup({ exactSize })}
                    className="h-7"
                  />
                </Field>
              </div>
            </Section>

            {group.animation && (
              <Section title="Animación">
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Modo">
                    <NumberInput value={group.animation.mode} min={0} max={1} onChange={(mode) =>
                      mutateThing('Modo de animación', (t) => {
                        const g = t.groups[Math.min(groupIndex, t.groups.length - 1)]
                        if (g.animation) g.animation.mode = mode
                      })
                    } className="h-7" />
                  </Field>
                  <Field label="Loop">
                    <NumberInput value={group.animation.loopCount} onChange={(loopCount) =>
                      mutateThing('Loop de animación', (t) => {
                        const g = t.groups[Math.min(groupIndex, t.groups.length - 1)]
                        if (g.animation) g.animation.loopCount = loopCount
                      })
                    } className="h-7" />
                  </Field>
                  <Field label="Start">
                    <NumberInput value={group.animation.startFrame} onChange={(startFrame) =>
                      mutateThing('Frame inicial', (t) => {
                        const g = t.groups[Math.min(groupIndex, t.groups.length - 1)]
                        if (g.animation) g.animation.startFrame = startFrame
                      })
                    } className="h-7" />
                  </Field>
                </div>
                <div className="mt-2 flex flex-col gap-1">
                  {group.animation.durations.map((duration, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <span className="w-16 font-mono text-[10px] text-dim">frame {index}</span>
                      <NumberInput
                        value={duration.min}
                        min={0}
                        className="h-6"
                        onChange={(min) =>
                          mutateThing('Duración de frame', (t) => {
                            const g = t.groups[Math.min(groupIndex, t.groups.length - 1)]
                            if (g.animation?.durations[index]) g.animation.durations[index] = { ...g.animation.durations[index], min }
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </Section>
            )}

            <Section title="Flags activos" defaultOpen>
              <Infos thing={thing} />
            </Section>

            <Section title="Firma y layout" defaultOpen={false}>
              <div className="flex flex-col gap-1 font-mono text-[10.5px] text-dim">
                <span>dat signature: 0x{project.dat.signature.toString(16)}</span>
                <span>spr signature: 0x{project.spr.signature.toString(16)}</span>
                <span>
                  extended: {String(project.features.extended)} · alpha: {String(project.features.transparency)}
                </span>
                <span>animaciones: {String(project.features.enhancedAnimations)} · frame groups: {String(project.features.frameGroups)}</span>
              </div>
            </Section>
          </>
        ) : (
          <>
            <div className="sticky top-0 z-10 border-b border-line bg-surface/95 px-3 py-2 backdrop-blur">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-dim" />
                <TextInput
                  value={flagFilter}
                  onChange={(e) => setFlagFilter(e.target.value)}
                  placeholder="Filtrar flags…"
                  className="h-7 pl-8 text-[11.5px]"
                />
              </div>
              <div className="mt-1.5 flex items-center gap-1 text-[10px] text-dim">
                <SlidersHorizontal className="size-3" />
                {filteredFlags.length} flags disponibles en {project.label}
              </div>
            </div>
            <div className="p-2">
              {filteredFlags.map((flag) => (
                <FlagEditor
                  key={flag}
                  flag={flag}
                  value={(thing.flags as Record<string, unknown>)[flag]}
                  onChange={(value) => setFlag(flag, value)}
                />
              ))}
              {filteredFlags.length === 0 && <p className="px-2 py-4 text-center text-[11px] text-dim">Ningún flag coincide.</p>}
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-line px-3 py-2 text-[10px] text-dim">
        <span className="truncate">{project.label}</span>
        <span className="ml-auto">rev {revision}</span>
      </div>
    </aside>
  )
}
