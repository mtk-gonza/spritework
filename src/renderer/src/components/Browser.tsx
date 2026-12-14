import { useMemo, useState } from 'react'
import { Grid3x3, Search, Star, X } from 'lucide-react'
import type { ThingCategory, ThingType } from '@shared/tibia/core/index.ts'
import { useAppStore, thingTitle } from '../store/useAppStore'
import { VirtualGrid } from './VirtualGrid'
import { SpriteThumb, ThingThumb } from './thumbs'
import { Badge, IconButton, TextInput } from './ui'
import { cn, formatNumber } from '../lib/utils'

const TABS: Array<{ id: ThingCategory; label: string }> = [
  { id: 'item', label: 'Items' },
  { id: 'outfit', label: 'Outfits' },
  { id: 'effect', label: 'Efectos' },
  { id: 'missile', label: 'Missiles' }
]

function marketName(thing: ThingType): string {
  return thing.flags.market?.name ?? ''
}

export function Browser() {
  const project = useAppStore((s) => s.project)
  const meta = useAppStore((s) => s.meta)
  const category = useAppStore((s) => s.category)
  const setCategory = useAppStore((s) => s.setCategory)
  const search = useAppStore((s) => s.search)
  const setSearch = useAppStore((s) => s.setSearch)
  const selection = useAppStore((s) => s.selection)
  const selectThing = useAppStore((s) => s.selectThing)
  const focusThing = useAppStore((s) => s.focusThing)
  const openSpriteEditor = useAppStore((s) => s.openSpriteEditor)
  const spriteEditorId = useAppStore((s) => s.spriteEditorId)
  const rail = useAppStore((s) => s.rail)
  const itemNames = useAppStore((s) => s.itemNames)
  const multiIds = useAppStore((s) => s.multiIds)
  const setMulti = useAppStore((s) => s.setMulti)
  const toggleMulti = useAppStore((s) => s.toggleMulti)
  const favorites = useAppStore((s) => s.favorites)
  const toggleFavorite = useAppStore((s) => s.toggleFavorite)
  const [favOnly, setFavOnly] = useState(false)

  const things = useMemo(() => {
    if (!project) return [] as ThingType[]
    const list = project.list(category)
    const query = search.trim().toLowerCase()
    const filtered = !query
      ? list
      : list.filter((thing) => {
          const name = (marketName(thing) || itemNames[thing.id] || '').toLowerCase()
          return String(thing.id).includes(query) || name.includes(query)
        })
    if (!favOnly) return filtered
    return filtered.filter((thing) => favorites[`${category}:${thing.id}`])
  }, [project, category, search, itemNames, favOnly, favorites])

  const pick = (id: number, e: React.MouseEvent) => {
    if (e.shiftKey && selection?.category === category) {
      const ids = things.map((thing) => thing.id)
      const from = ids.indexOf(selection.id)
      const to = ids.indexOf(id)
      if (from >= 0 && to >= 0) {
        const [a, b] = from < to ? [from, to] : [to, from]
        setMulti(ids.slice(a, b + 1))
        focusThing(category, id)
        return
      }
    }
    if (e.ctrlKey || e.metaKey) {
      toggleMulti(id, true)
      focusThing(category, id)
      return
    }
    selectThing(category, id, false)
  }

  const spriteIds = useMemo(() => {
    if (!project) return [] as number[]
    const total = project.spr.count
    const query = search.trim()
    if (!query) return Array.from({ length: total }, (_, i) => i + 1)
    return Array.from({ length: total }, (_, i) => i + 1).filter((id) => String(id).includes(query))
  }, [project, search])

  if (!project || !meta) return null

  const isSprites = rail === 'sprites'

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-3 border-b border-line bg-surface/70 px-3">
        {!isSprites ? (
          <div className="flex items-center gap-1">
            {TABS.map((tab) => {
              const active = category === tab.id
              const count = meta.counts[tab.id]
              return (
                <button
                  key={tab.id}
                  onClick={() => setCategory(tab.id)}
                  className={cn(
                    'flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors',
                    active ? 'bg-surface-3 text-fg' : 'text-muted hover:bg-surface-2 hover:text-fg'
                  )}
                >
                  {tab.label}
                  <span className={cn('font-mono text-[10px]', active ? 'text-accent-2' : 'text-dim')}>{formatNumber(count)}</span>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-fg">
            <Grid3x3 className="size-4 text-accent-2" />
            Biblioteca de sprites
            <Badge>{formatNumber(meta.spriteCount)}</Badge>
          </div>
        )}

        <div className="relative ml-auto w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-dim" />
          <TextInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isSprites ? 'Buscar sprite por id…' : 'Buscar por id o nombre…'}
            className="h-7 pl-8 text-[12px]"
          />
          {search && (
            <button
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-dim hover:bg-surface-3 hover:text-fg"
              onClick={() => setSearch('')}
              title="Limpiar búsqueda"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        {!isSprites && (
          <button
            onClick={() => setFavOnly((value) => !value)}
            title={favOnly ? 'Mostrar todos' : 'Mostrar solo favoritos'}
            className={cn(
              'flex h-7 items-center gap-1 rounded-md border px-2 text-[11.5px] transition-colors',
              favOnly ? 'border-accent/50 bg-accent-soft text-accent-2' : 'border-line bg-surface text-muted hover:text-fg'
            )}
          >
            <Star className={cn('size-3.5', favOnly && 'fill-current')} />
            Favoritos
          </button>
        )}
      </div>

      {!isSprites ? (
        <VirtualGrid
          count={things.length}
          cellWidth={68}
          cellHeight={82}
          gap={4}
          renderCell={(index) => {
            const thing = things[index]
            const selected = selection?.category === category && selection.id === thing.id
            const isMulti = multiIds.includes(thing.id)
            const favorite = Boolean(favorites[`${category}:${thing.id}`])
            const name = marketName(thing) || itemNames[thing.id] || ''
            return (
              <div
                key={thing.id}
                onDoubleClick={() => selectThing(category, thing.id, true)}
                title={`${thingTitle(category, thing.id)}${name ? ` · ${name}` : ''}`}
                className={cn(
                  'group relative flex h-full w-full flex-col items-center justify-center gap-1 rounded-md border transition-colors',
                  selected
                    ? 'border-accent/70 bg-accent-soft/70'
                    : isMulti
                      ? 'border-accent/40 bg-accent-soft/30'
                      : 'border-transparent bg-surface-2/40 hover:border-line-strong hover:bg-surface-3'
                )}
              >
                <button className="flex h-full w-full flex-col items-center justify-center gap-1" onClick={(e) => pick(thing.id, e)}>
                  <div className="checker flex size-[54px] items-center justify-center overflow-hidden rounded">
                    <ThingThumb thing={thing} maxSize={52} />
                  </div>
                  <span className={cn('font-mono text-[10px]', selected ? 'text-accent-2' : 'text-dim group-hover:text-muted')}>
                    {thing.id}
                  </span>
                </button>
                <button
                  title={favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleFavorite(category, thing.id)
                  }}
                  className={cn(
                    'absolute top-0.5 left-0.5 rounded p-0.5 transition-opacity',
                    favorite ? 'text-warn' : 'text-dim opacity-0 group-hover:opacity-100 hover:text-warn'
                  )}
                >
                  <Star className={cn('size-3', favorite && 'fill-current')} />
                </button>
                {isMulti && (
                  <span className="absolute top-1 right-1 rounded bg-accent px-1 font-mono text-[8px] text-white">sel</span>
                )}
              </div>
            )
          }}
        />
      ) : (
        <VirtualGrid
          count={spriteIds.length}
          cellWidth={56}
          cellHeight={56}
          gap={4}
          renderCell={(index) => {
            const id = spriteIds[index]
            return (
              <button
                onClick={() => openSpriteEditor(id)}
                title={`Sprite ${id}`}
                className={cn(
                  'checker group relative flex size-full items-center justify-center rounded-md border transition-colors',
                  spriteEditorId === id ? 'border-accent/70' : 'border-transparent hover:border-line-strong'
                )}
              >
                <SpriteThumb id={id} />
                <span className="absolute right-0.5 bottom-0.5 rounded bg-black/55 px-1 font-mono text-[9px] text-white/70 opacity-0 transition-opacity group-hover:opacity-100">
                  {id}
                </span>
              </button>
            )
          }}
        />
      )}

      <div className="flex h-7 shrink-0 items-center justify-between border-t border-line bg-surface/60 px-3 text-[10.5px] text-dim">
        <span>
          {isSprites
            ? `${formatNumber(spriteIds.length)} sprites`
            : `${formatNumber(things.length)} ${TABS.find((t) => t.id === category)?.label.toLowerCase()}`}
        </span>
        <span className="flex items-center gap-3">
          <span>Doble clic para abrir el editor</span>
          <IconButton label="Importar imágenes" onClick={() => void window.api.dialog.openImages().then((r) => {
            if (!r.canceled) void useAppStore.getState().importSprites(r.files)
          })}>
            <span className="text-[11px]">Importar</span>
          </IconButton>
        </span>
      </div>
    </div>
  )
}
