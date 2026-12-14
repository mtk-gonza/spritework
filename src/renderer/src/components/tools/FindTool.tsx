import { useMemo, useRef, useState } from 'react'
import { Clipboard, ImagePlus, Search, Sparkles } from 'lucide-react'
import { DAT_FORMATS, FLAG_INFO, supportedFlags, type FlagName } from '@shared/tibia/core/index.ts'
import { useAppStore } from '../../store/useAppStore'
import { decodeImageFile, rgbaToDataUrl } from '../../lib/image'
import { similarToSprite, type SimilarSprite } from '../../lib/analysis'
import { SpriteThumb, ThingThumb } from '../thumbs'
import { Badge, Button, Field, Section, Select, TextInput } from '../ui'
import { cn } from '../../lib/utils'

type Mode = 'image' | 'similar' | 'flag'

export function FindTool() {
  const project = useAppStore((s) => s.project)
  const revision = useAppStore((s) => s.revision)
  const category = useAppStore((s) => s.category)
  const selection = useAppStore((s) => s.selection)
  const spriteEditorId = useAppStore((s) => s.spriteEditorId)
  const openSpriteEditor = useAppStore((s) => s.openSpriteEditor)
  const selectThing = useAppStore((s) => s.selectThing)
  const findSimilar = useAppStore((s) => s.findSimilar)
  const notify = useAppStore((s) => s.notify)
  const [mode, setMode] = useState<Mode>('image')
  const [preview, setPreview] = useState<string | null>(null)
  const [results, setResults] = useState<SimilarSprite[]>([])
  const [dragging, setDragging] = useState(false)
  const [flag, setFlag] = useState<FlagName>('pickupable')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const flags = useMemo(() => {
    if (!project) return [] as FlagName[]
    return supportedFlags(project.features.datFormat)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project])

  const sourceSprite = useMemo(() => {
    if (!project) return undefined
    if (spriteEditorId) return spriteEditorId
    if (!selection) return undefined
    const thing = project.get(selection.category, selection.id)
    for (const group of thing?.groups ?? []) {
      const id = group.sprites.find(Boolean)
      if (id) return id
    }
    return undefined
  }, [project, spriteEditorId, selection, revision])

  const similar = useMemo(() => {
    if (!project || mode !== 'similar' || !sourceSprite) return [] as SimilarSprite[]
    return similarToSprite(project, sourceSprite, 48)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, mode, sourceSprite, revision])

  const flagged = useMemo(() => {
    if (!project || mode !== 'flag') return []
    return project
      .list(category)
      .filter((thing) => (thing.flags as Record<string, unknown>)[flag] !== undefined)
      .slice(0, 300)
  }, [project, mode, category, flag, revision])

  const analyze = async (data: Uint8Array) => {
    setBusy(true)
    try {
      const image = await decodeImageFile(data)
      const scale = Math.max(1, Math.min(8, Math.floor(160 / Math.max(image.width, image.height))))
      setPreview(rgbaToDataUrl(image.data, image.width, image.height, scale))
      const matches = findSimilar(image)
      setResults(matches)
      if (!matches.length) notify('No se encontraron sprites parecidos', 'error')
    } catch (error) {
      notify(`No se pudo leer la imagen: ${(error as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const pickFile = async () => {
    const result = (await window.api.dialog.openFile({
      title: 'Buscar sprites por imagen',
      filters: [{ name: 'Imágenes', extensions: ['png', 'bmp', 'jpg', 'jpeg', 'webp'] }]
    })) as { canceled: boolean; data?: Uint8Array }
    if (!result.canceled && result.data) await analyze(result.data)
  }

  const paste = async () => {
    try {
      const items = await navigator.clipboard.read()
      for (const item of items) {
        for (const type of item.types) {
          if (!type.startsWith('image/')) continue
          const blob = await item.getType(type)
          await analyze(new Uint8Array(await blob.arrayBuffer()))
          return
        }
      }
      notify('El portapapeles no contiene una imagen', 'error')
    } catch (error) {
      notify(`No se pudo leer el portapapeles: ${(error as Error).message}`, 'error')
    }
  }

  if (!project) return null

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['image', 'Por imagen'],
            ['similar', 'Parecidos a un sprite'],
            ['flag', 'Por flag']
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setMode(id)}
            className={cn(
              'h-7 rounded-md px-2.5 text-[12px] font-medium transition-colors',
              mode === id ? 'bg-accent-soft text-fg' : 'text-muted hover:bg-surface-3 hover:text-fg'
            )}
          >
            {label}
          </button>
        ))}
        <Badge tone="accent">{DAT_FORMATS[project.features.datFormat].label}</Badge>
      </div>

      {mode === 'image' && (
        <>
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={async (e) => {
              e.preventDefault()
              setDragging(false)
              const file = e.dataTransfer.files?.[0]
              if (!file) return
              await analyze(new Uint8Array(await file.arrayBuffer()))
            }}
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors',
              dragging ? 'border-accent bg-accent-soft/40' : 'border-line-strong bg-surface/40 hover:border-accent/60'
            )}
            onClick={() => void pickFile()}
          >
            {preview ? (
              <img src={preview} alt="Buscar por imagen" className="pixel-img max-h-40 max-w-full" />
            ) : (
              <>
                <ImagePlus className="size-7 text-dim" />
                <div className="text-[12.5px] font-medium text-fg">Arrastra una imagen, pega o haz clic</div>
                <div className="text-[10.5px] text-dim">Recorta el sprite de una captura y el editor buscará coincidencias exactas o parecidas.</div>
              </>
            )}
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void pickFile()}>
              <Search className="size-3.5" /> Elegir imagen
            </Button>
            <Button size="sm" variant="subtle" onClick={() => void paste()}>
              <Clipboard className="size-3.5" /> Pegar del portapapeles
            </Button>
            {busy && <Badge>Buscando…</Badge>}
          </div>
          {results.length > 0 && (
            <>
              <div className="text-[11px] text-dim">{results.length} sprites ordenados por similitud.</div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(62px,1fr))] gap-2">
                {results.map((result) => (
                  <button
                    key={result.id}
                    onClick={() => openSpriteEditor(result.id)}
                    title={`Sprite ${result.id}: ${(result.similarity * 100).toFixed(1)}%`}
                    className="checker relative flex aspect-square items-center justify-center rounded-md border border-line transition-colors hover:border-accent/70"
                  >
                    <SpriteThumb id={result.id} />
                    <span className="absolute right-0.5 bottom-0.5 rounded bg-black/65 px-1 font-mono text-[8px] text-white/80">
                      {result.id}
                    </span>
                    <span className="absolute top-0.5 left-0.5 rounded bg-accent/85 px-1 font-mono text-[8px] text-white">
                      {(result.similarity * 100).toFixed(0)}%
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {mode === 'similar' && (
        <>
          <div className="rounded-lg border border-line bg-surface px-3 py-2 text-[11.5px] text-muted">
            {sourceSprite ? (
              <>
                Comparando con <span className="font-mono text-fg">sprite {sourceSprite}</span>
                {spriteEditorId ? ' (editor abierto)' : ' (elemento seleccionado)'}
              </>
            ) : (
              'Selecciona un elemento o abre un sprite en el editor.'
            )}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(62px,1fr))] gap-2">
            {similar.map((result) => (
              <button
                key={result.id}
                onClick={() => openSpriteEditor(result.id)}
                title={`Sprite ${result.id}: ${(result.similarity * 100).toFixed(1)}%`}
                className="checker relative flex aspect-square items-center justify-center rounded-md border border-line hover:border-accent/70"
              >
                <SpriteThumb id={result.id} />
                <span className="absolute right-0.5 bottom-0.5 rounded bg-black/65 px-1 font-mono text-[8px] text-white/80">{result.id}</span>
                <span className="absolute top-0.5 left-0.5 rounded bg-black/65 px-1 font-mono text-[8px] text-white/80">
                  {(result.similarity * 100).toFixed(0)}%
                </span>
              </button>
            ))}
            {!similar.length && <p className="text-[11px] text-dim">Sin sprites parecidos.</p>}
          </div>
        </>
      )}

      {mode === 'flag' && (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-56">
              <Field label="Flag">
                <Select value={flag} onChange={(e) => setFlag(e.target.value as FlagName)} className="h-8">
                  {flags.map((name) => (
                    <option key={name} value={name}>
                      {FLAG_INFO[name]?.label ?? name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Badge>{flagged.length} resultados</Badge>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(70px,1fr))] gap-2">
            {flagged.map((thing) => (
              <button
                key={thing.id}
                onClick={() => selectThing(category, thing.id, true)}
                title={`${category} ${thing.id}`}
                className="group flex flex-col items-center gap-0.5 rounded-md border border-transparent p-1 hover:border-line-strong hover:bg-surface-3"
              >
                <div className="checker flex size-12 items-center justify-center rounded">
                  <ThingThumb thing={thing} maxSize={48} />
                </div>
                <span className="font-mono text-[9.5px] text-dim">{thing.id}</span>
              </button>
            ))}
            {!flagged.length && <p className="text-[11px] text-dim">Ningún elemento tiene esa flag.</p>}
          </div>
        </>
      )}
    </div>
  )
}
