import { useState } from 'react'
import { Archive, Download, FileImage, Film, Package, Upload } from 'lucide-react'
import type { ThingCategory } from '@shared/tibia/core/index.ts'
import { useAppStore, thingTitle } from '../../store/useAppStore'
import { Badge, Button, Checkbox, Field, Section, Select } from '../ui'

export function ExportTool() {
  const project = useAppStore((s) => s.project)
  const meta = useAppStore((s) => s.meta)
  const category = useAppStore((s) => s.category)
  const selection = useAppStore((s) => s.selection)
  const multiIds = useAppStore((s) => s.multiIds)
  const exportClientZip = useAppStore((s) => s.exportClientZip)
  const exportAllSprites = useAppStore((s) => s.exportAllSprites)
  const exportThing = useAppStore((s) => s.exportThing)
  const exportAnimation = useAppStore((s) => s.exportAnimation)
  const exportSheetsZip = useAppStore((s) => s.exportSheetsZip)
  const exportCwm = useAppStore((s) => s.exportCwm)
  const convertToAssets = useAppStore((s) => s.convertToAssets)
  const [includeClient, setIncludeClient] = useState(true)
  const [includeSprites, setIncludeSprites] = useState(true)
  const [sheetCategory, setSheetCategory] = useState<ThingCategory>('item')
  const [cwmSize, setCwmSize] = useState(64)
  const [animationScale, setAnimationScale] = useState(1)
  const [assetsVersion, setAssetsVersion] = useState(1287)

  if (!project || !meta) return null
  const selectedId = multiIds[0] ?? (selection?.category === category ? selection.id : undefined)
  const selected = selectedId ? project.get(category, selectedId) : undefined
  const animated = selected ? Math.max(...selected.groups.map((group) => group.frames)) > 1 : false

  return (
    <div className="grid gap-4 p-4 lg:grid-cols-2">
      <Section title="Cliente completo (.zip)">
        <p className="text-[11px] leading-relaxed text-muted">
          Empaqueta el cliente con los archivos compilados, una hoja PNG por elemento y cada sprite como PNG independiente,
          además de un manifiesto con firmas y conteos.
        </p>
        <div className="mt-2 flex flex-col gap-1">
          <Checkbox label="Incluir Tibia.dat y Tibia.spr compilados" checked={includeClient} onChange={setIncludeClient} />
          <Checkbox label="Incluir todos los sprites como PNG" checked={includeSprites} onChange={setIncludeSprites} />
        </div>
        <Button variant="primary" className="mt-3" onClick={() => void exportClientZip({ includeClient, includeSprites })}>
          <Archive className="size-4" /> Exportar cliente ZIP
        </Button>
      </Section>

      <Section title="Sprites y hojas">
        <div className="flex flex-col gap-2">
          <Button onClick={() => void exportAllSprites()}>
            <Download className="size-4" /> Exportar todos los sprites a PNG
          </Button>
          <Button disabled={!selected} onClick={() => selection && void exportThing(selection.category, selection.id)}>
            <FileImage className="size-4" /> Exportar hoja del elemento seleccionado
          </Button>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Field label="Categoría de hojas">
                <Select value={sheetCategory} onChange={(e) => setSheetCategory(e.target.value as ThingCategory)} className="h-8">
                  <option value="item">Items</option>
                  <option value="outfit">Outfits</option>
                  <option value="effect">Efectos</option>
                  <option value="missile">Missiles</option>
                </Select>
              </Field>
            </div>
            <Button onClick={() => void exportSheetsZip(sheetCategory)}>
              <Package className="size-4" /> ZIP de hojas
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Animaciones">
        <p className="text-[11px] leading-relaxed text-muted">
          Exporta la animación del elemento seleccionado respetando las duraciones de frame. Si no hay selección, abre antes un
          efecto o item animado.
        </p>
        {selected ? (
          <div className="mt-2 rounded-md border border-line bg-surface px-3 py-2 text-[11.5px]">
            <span className="font-medium text-fg">{thingTitle(category, selected.id)}</span>
            <span className="ml-2 text-dim">
              {Math.max(...selected.groups.map((group) => group.frames))} frames
            </span>
            {!animated && <span className="ml-2 text-warn">(estático: se exportará 1 frame)</span>}
          </div>
        ) : (
          <p className="mt-2 text-[11px] text-dim">Sin elemento seleccionado.</p>
        )}
        <div className="mt-2 flex items-end gap-2">
          <div className="w-28">
            <Field label="Escala">
              <Select value={animationScale} onChange={(e) => setAnimationScale(Number(e.target.value))} className="h-8">
                <option value={1}>1× (32px)</option>
                <option value={2}>2× (64px)</option>
                <option value={4}>4× (128px)</option>
              </Select>
            </Field>
          </div>
          <Button disabled={!selected} onClick={() => selected && void exportAnimation(category, selected.id, 'gif', animationScale)}>
            <Film className="size-4" /> GIF
          </Button>
          <Button disabled={!selected} onClick={() => selected && void exportAnimation(category, selected.id, 'apng', animationScale)}>
            <Film className="size-4" /> APNG
          </Button>
        </div>
        <p className="mt-2 text-[10px] text-dim">La escala se aplica al render antes de codificar. APNG conserva transparencia completa.</p>
      </Section>

      <Section title="Alta resolución (OTCv8)">
        <p className="text-[11px] leading-relaxed text-muted">
          Genera un <span className="font-mono text-fg">Tibia.cwm</span> con los sprites en alta resolución. Los sprites sin
          versión hi-res se escalan desde el SPR.
        </p>
        <div className="mt-2 flex items-end gap-2">
          <div className="w-32">
            <Field label="Tamaño">
              <Select value={cwmSize} onChange={(e) => setCwmSize(Number(e.target.value))} className="h-8">
                <option value={32}>32 × 32</option>
                <option value={64}>64 × 64</option>
                <option value={128}>128 × 128</option>
              </Select>
            </Field>
          </div>
          <Button onClick={() => void exportCwm(cwmSize)}>
            <Upload className="size-4" /> Exportar Tibia.cwm
          </Button>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <Badge tone={meta.hasHiRes ? 'good' : 'neutral'}>{meta.hasHiRes ? 'CWM cargado' : 'Sin hi-res'}</Badge>
          <span className="text-[10.5px] text-dim">{project.spr.count} sprites</span>
        </div>
      </Section>

      <Section title="Tibia 11+ · assets">
        <p className="text-[11px] leading-relaxed text-muted">
          Convierte este cliente <span className="font-mono text-fg">.dat/.spr</span> en una carpeta de assets moderna:
          <span className="font-mono text-fg"> appearances.dat</span>, <span className="font-mono text-fg">catalog-content.json</span>{' '}
          y hojas <span className="font-mono text-fg">.bmp.lzma</span>. Los elementos grandes se recomponen en sprites de 64,
          96 y 128 px.
        </p>
        <div className="mt-2 flex items-end gap-2">
          <div className="w-36">
            <Field label="Versión destino">
              <Select value={assetsVersion} onChange={(e) => setAssetsVersion(Number(e.target.value))} className="h-8">
                <option value={1100}>11.00</option>
                <option value={1287}>12.87</option>
                <option value={1310}>13.10</option>
                <option value={1340}>13.40</option>
                <option value={1411}>14.11</option>
                <option value={1501}>15.01</option>
                <option value={1510}>15.10</option>
              </Select>
            </Field>
          </div>
          <Button disabled={project.isAssets} onClick={() => void convertToAssets(assetsVersion)}>
            <Package className="size-4" /> Convertir a assets 11+
          </Button>
        </div>
        {project.isAssets && (
          <p className="mt-2 text-[10.5px] text-dim">Este cliente ya está abierto como assets: guarda con Ctrl+S para escribir appearances.dat y las hojas nuevas.</p>
        )}
      </Section>

      <Section title="Resumen del cliente">
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          {(['item', 'outfit', 'effect', 'missile'] as const).map((entry) => (
            <div key={entry} className="rounded-md border border-line bg-surface px-2 py-1.5">
              <div className="text-dim">{entry}s</div>
              <div className="font-mono text-fg">{project.counts()[entry].toLocaleString('es')}</div>
            </div>
          ))}
          <div className="rounded-md border border-line bg-surface px-2 py-1.5">
            <div className="text-dim">sprites</div>
            <div className="font-mono text-fg">{project.spr.count.toLocaleString('es')}</div>
          </div>
          <div className="rounded-md border border-line bg-surface px-2 py-1.5">
            <div className="text-dim">versión</div>
            <div className="font-mono text-fg">{project.label}</div>
          </div>
        </div>
      </Section>
    </div>
  )
}
