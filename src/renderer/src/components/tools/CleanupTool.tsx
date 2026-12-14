import { useMemo, useState } from 'react'
import { Boxes, Copy, Layers, Sparkles, Trash2, TrendingUp } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import { clientStats, collectUsage, duplicateSpriteGroups, unusedSpriteIds } from '../../lib/analysis'
import { SpriteThumb } from '../thumbs'
import { Badge, Button, Section } from '../ui'

export function CleanupTool() {
  const project = useAppStore((s) => s.project)
  const revision = useAppStore((s) => s.revision)
  const removeUnusedSprites = useAppStore((s) => s.removeUnusedSprites)
  const mergeDuplicateSprites = useAppStore((s) => s.mergeDuplicateSprites)
  const openSpriteEditor = useAppStore((s) => s.openSpriteEditor)
  const selectThing = useAppStore((s) => s.selectThing)
  const [showAllUnused, setShowAllUnused] = useState(false)
  const [showAllDuplicates, setShowAllDuplicates] = useState(false)

  const data = useMemo(() => {
    if (!project) return null
    return {
      stats: clientStats(project),
      unused: unusedSpriteIds(project),
      duplicates: duplicateSpriteGroups(project).slice(0, 1000),
      usage: collectUsage(project)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, revision])

  const mostUsed = useMemo(() => {
    if (!project || !data) return [] as number[]
    const ids: number[] = []
    for (let id = 1; id <= project.spr.count; id++) if (data.usage.counts[id] > 1) ids.push(id)
    return ids.sort((a, b) => data.usage.counts[b] - data.usage.counts[a]).slice(0, 24)
  }, [data, project])

  if (!project || !data) return null
  const { stats } = data

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Sprites" value={stats.sprites} />
        <Stat label="Usados" value={stats.usedSprites} />
        <Stat label="Sin usar" value={stats.unusedSprites} tone="warn" />
        <Stat label="Duplicados" value={stats.duplicateSprites} tone="warn" />
        <Stat label="Vacíos" value={stats.emptySprites} />
        <Stat label="Animados" value={stats.animatedThings} tone="accent" />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={() => removeUnusedSprites()} disabled={!stats.unusedSprites}>
          <Trash2 className="size-3.5" /> Eliminar {stats.unusedSprites} sprites sin usar
        </Button>
        <Button size="sm" onClick={() => mergeDuplicateSprites()} disabled={!stats.duplicateSprites}>
          <Copy className="size-3.5" /> Fusionar {stats.duplicateSprites} duplicados
        </Button>
      </div>

      <Section title="Cosas con más sprites / animaciones">
        <div className="grid gap-2 md:grid-cols-3">
          <InfoCard
            icon={<Layers className="size-4" />}
            label="Más sprites"
            value={stats.mostSpritesThing ? `${stats.mostSpritesThing.category} ${stats.mostSpritesThing.id}` : '—'}
            hint={stats.mostSpritesThing ? `${stats.mostSpritesThing.sprites} sprites` : ''}
            onClick={
              stats.mostSpritesThing
                ? () => selectThing(stats.mostSpritesThing!.category, stats.mostSpritesThing!.id, true)
                : undefined
            }
          />
          <InfoCard
            icon={<Sparkles className="size-4" />}
            label="Animación más larga"
            value={stats.longestAnimation ? `${stats.longestAnimation.category} ${stats.longestAnimation.id}` : '—'}
            hint={stats.longestAnimation ? `${stats.longestAnimation.frames} frames` : ''}
            onClick={
              stats.longestAnimation
                ? () => selectThing(stats.longestAnimation!.category, stats.longestAnimation!.id, true)
                : undefined
            }
          />
          <InfoCard
            icon={<Boxes className="size-4" />}
            label="Más grande"
            value={stats.largestThing ? `${stats.largestThing.category} ${stats.largestThing.id}` : '—'}
            hint={stats.largestThing ? `${stats.largestThing.tiles} tiles` : ''}
            onClick={
              stats.largestThing
                ? () => selectThing(stats.largestThing!.category, stats.largestThing!.id, true)
                : undefined
            }
          />
        </div>
      </Section>

      <Section title={`Sprites sin usar (${data.unused.length})`} right={<Badge tone="warn">{data.unused.length}</Badge>}>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-1.5">
          {(showAllUnused ? data.unused : data.unused.slice(0, 60)).map((id) => (
            <button
              key={id}
              onClick={() => openSpriteEditor(id)}
              title={`Sprite ${id}`}
              className="checker relative flex aspect-square items-center justify-center rounded border border-line hover:border-accent/60"
            >
              <SpriteThumb id={id} />
              <span className="absolute right-0.5 bottom-0.5 rounded bg-black/60 px-1 font-mono text-[8px] text-white/70">{id}</span>
            </button>
          ))}
        </div>
        {data.unused.length > 60 && (
          <Button size="sm" variant="ghost" className="mt-2" onClick={() => setShowAllUnused((value) => !value)}>
            {showAllUnused ? 'Mostrar menos' : `Mostrar los ${data.unused.length}`}
          </Button>
        )}
        {!data.unused.length && <p className="text-[11px] text-dim">Todos los sprites están en uso.</p>}
      </Section>

      <Section title={`Sprites duplicados (${data.duplicates.length} grupos)`} right={<Badge tone="warn">{stats.duplicateSprites}</Badge>}>
        <div className="flex flex-col gap-2">
          {(showAllDuplicates ? data.duplicates : data.duplicates.slice(0, 25)).map((group) => (
            <div key={group.keep} className="flex items-center gap-2 rounded-md border border-line bg-surface px-2 py-1.5">
              <button
                onClick={() => openSpriteEditor(group.keep)}
                className="checker flex size-9 shrink-0 items-center justify-center rounded border border-line"
                title={`Mantener sprite ${group.keep}`}
              >
                <SpriteThumb id={group.keep} />
              </button>
              <div className="min-w-0 flex-1">
                <div className="font-mono text-[11px] text-fg">#{group.keep}</div>
                <div className="truncate font-mono text-[10px] text-dim">duplicados: {group.duplicates.slice(0, 20).join(', ')}{group.duplicates.length > 20 ? '…' : ''}</div>
              </div>
              <Badge>{group.duplicates.length + 1} iguales</Badge>
            </div>
          ))}
          {data.duplicates.length > 25 && (
            <Button size="sm" variant="ghost" onClick={() => setShowAllDuplicates((value) => !value)}>
              {showAllDuplicates ? 'Mostrar menos' : `Mostrar los ${data.duplicates.length} grupos`}
            </Button>
          )}
          {!data.duplicates.length && <p className="text-[11px] text-dim">No hay sprites idénticos.</p>}
        </div>
      </Section>

      <Section title="Sprites más reutilizados" right={<TrendingUp className="size-3.5 text-dim" />}>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-1.5">
          {mostUsed.map((id) => (
            <button
              key={id}
              onClick={() => openSpriteEditor(id)}
              title={`Sprite ${id}: usado ${data.usage.counts[id]} veces`}
              className="checker relative flex aspect-square items-center justify-center rounded border border-line hover:border-accent/60"
            >
              <SpriteThumb id={id} />
              <span className="absolute right-0.5 bottom-0.5 rounded bg-accent/80 px-1 font-mono text-[8px] text-white">{data.usage.counts[id]}</span>
            </button>
          ))}
          {!mostUsed.length && <p className="text-[11px] text-dim">Ningún sprite se repite.</p>}
        </div>
      </Section>
    </div>
  )
}

function Stat({ label, value, tone = 'neutral' }: { label: string; value: number; tone?: 'neutral' | 'warn' | 'accent' }) {
  const color = tone === 'warn' ? 'text-warn' : tone === 'accent' ? 'text-accent-2' : 'text-fg'
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2">
      <div className="text-[10px] font-semibold tracking-wide text-dim uppercase">{label}</div>
      <div className={`mt-0.5 font-mono text-lg font-semibold ${color}`}>{value.toLocaleString('es')}</div>
    </div>
  )
}

function InfoCard({
  icon,
  label,
  value,
  hint,
  onClick
}: {
  icon: React.ReactNode
  label: string
  value: string
  hint: string
  onClick?: () => void
}) {
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-3 py-2 text-left transition-colors disabled:opacity-60 enabled:hover:border-accent/50"
    >
      <span className="text-accent-2">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[10px] text-dim uppercase">{label}</span>
        <span className="block truncate text-[11.5px] font-medium text-fg">{value}</span>
        <span className="block text-[10px] text-dim">{hint}</span>
      </span>
    </button>
  )
}
