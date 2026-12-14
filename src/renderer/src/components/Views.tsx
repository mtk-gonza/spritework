import { ExternalLink, FolderOpen, History, Keyboard, Layers, Moon, Sun, Trash2 } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { Badge, Button, IconButton, Section } from './ui'
import { formatBytes } from '../lib/utils'

export function RecentView() {
  const recent = useAppStore((s) => s.recent)
  const openClient = useAppStore((s) => s.openClient)
  const loadRecent = useAppStore((s) => s.loadRecent)

  return (
    <div className="scroll-thin h-full overflow-auto p-5">
      <div className="mb-4 flex items-center gap-2">
        <History className="size-4 text-accent-2" />
        <h2 className="text-[14px] font-semibold text-fg">Clientes recientes</h2>
        <Badge>{recent.length}</Badge>
      </div>
      {recent.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line px-4 py-10 text-center text-[12px] text-dim">
          No hay clientes recientes. Abre una carpeta con Tibia.dat y Tibia.spr.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {recent.map((entry) => (
            <div key={entry.path} className="group flex items-center gap-3 rounded-lg border border-line bg-surface-2/60 px-3 py-2.5">
              <span className="gradient-brand flex size-9 shrink-0 items-center justify-center rounded-md text-[11px] font-bold text-white">
                {entry.label.slice(0, 2).toUpperCase()}
              </span>
              <button className="min-w-0 flex-1 text-left" onClick={() => void openClient(entry.path)}>
                <div className="truncate text-[12.5px] font-medium text-fg">{entry.label}</div>
                <div className="truncate font-mono text-[10.5px] text-dim">{entry.path}</div>
              </button>
              {entry.version && <Badge tone="accent">{entry.version}</Badge>}
              <IconButton label="Quitar" onClick={() => void window.api.recent.remove(entry.path).then(loadRecent)}>
                <Trash2 className="size-3.5" />
              </IconButton>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const SHORTCUTS = [
  ['Abrir cliente', 'Ctrl + O'],
  ['Guardar', 'Ctrl + S'],
  ['Guardar como / convertir', 'Ctrl + Shift + S'],
  ['Deshacer / rehacer', 'Ctrl + Z / Ctrl + Shift + Z'],
  ['Paleta de comandos', 'Ctrl + Shift + P'],
  ['Importar imágenes', 'Ctrl + I'],
  ['Cerrar pestaña activa', 'Ctrl + W']
]

const FAMILIES = [
  ['7.10 – 7.30', 'dat v1', 'Sprites RGB clásicos, sin pattern Z'],
  ['7.40 – 7.50', 'dat v2', 'Hangable y hooks'],
  ['7.55 – 7.72', 'dat v3', 'Ground border, pattern Z, offsets'],
  ['7.80 – 8.54', 'dat v4', 'Chargeable / ignore look'],
  ['8.55 – 9.86', 'dat v5', 'Translucent, cloth y market; extended 9.60+'],
  ['10.00 – 15.x', 'dat v6', 'Animaciones mejoradas y outfit frame groups']
]

export function SettingsView() {
  const meta = useAppStore((s) => s.meta)
  const theme = useAppStore((s) => s.theme)
  const setTheme = useAppStore((s) => s.setTheme)
  const favorites = useAppStore((s) => s.favorites)
  return (
    <div className="scroll-thin h-full overflow-auto">
      <div className="mx-auto max-w-3xl px-6 py-6">
        <h2 className="text-[16px] font-semibold text-fg">Ajustes e información</h2>
        <p className="mt-1 text-[12px] text-muted">
          Spritework Desktop trabaja siempre en local. Los backups se guardan en la carpeta{' '}
          <span className="font-mono text-fg">.spritework-backups</span> del cliente.
        </p>

        <div className="mt-5 overflow-hidden rounded-lg border border-line bg-surface-2/50">
          <Section title="Apariencia" defaultOpen>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant={theme === 'dark' ? 'primary' : 'subtle'} onClick={() => setTheme('dark')}>
                <Moon className="size-3.5" /> Tema oscuro
              </Button>
              <Button size="sm" variant={theme === 'light' ? 'primary' : 'subtle'} onClick={() => setTheme('light')}>
                <Sun className="size-3.5" /> Tema claro
              </Button>
              <Badge>{Object.keys(favorites).length} favoritos guardados</Badge>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-dim">
              El tema y los favoritos se guardan en este equipo. Marca elementos con la estrella de la cuadrícula y filtra el
              catálogo con el botón «Favoritos».
            </p>
          </Section>

          <Section title="Cliente actual">
            {meta ? (
              <div className="grid grid-cols-2 gap-3 text-[11.5px]">
                {[
                  ['Nombre', meta.name],
                  ['Versión', meta.label],
                  ['Tibia.dat', formatBytes(meta.datSize)],
                  ['Tibia.spr', formatBytes(meta.sprSize)],
                  ['Items', String(meta.counts.item)],
                  ['Outfits', String(meta.counts.outfit)],
                  ['Efectos', String(meta.counts.effect)],
                  ['Missiles', String(meta.counts.missile)],
                  ['Sprites', String(meta.spriteCount)],
                  ['Hi-res CWM', meta.hasHiRes ? 'Sí' : 'No']
                ].map(([label, value]) => (
                  <div key={label} className="rounded-md border border-line bg-surface px-2.5 py-2">
                    <div className="text-[10px] tracking-wide text-dim uppercase">{label}</div>
                    <div className="mt-0.5 truncate font-medium text-fg">{value}</div>
                  </div>
                ))}
                <div className="col-span-2 truncate rounded-md border border-line bg-surface px-2.5 py-2 font-mono text-[10.5px] text-muted">
                  {meta.dir}
                </div>
              </div>
            ) : (
              <p className="text-[11.5px] text-dim">Ningún cliente abierto.</p>
            )}
          </Section>

          <Section title="Atajos de teclado" defaultOpen>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              {SHORTCUTS.map(([label, keys]) => (
                <div key={label} className="flex items-center justify-between gap-2 border-b border-line/50 py-1 text-[11.5px]">
                  <span className="text-muted">{label}</span>
                  <kbd className="rounded border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-[10px] text-fg">{keys}</kbd>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Formatos soportados" defaultOpen>
            <div className="flex flex-col gap-1">
              {FAMILIES.map(([version, layout, notes]) => (
                <div key={version} className="flex items-baseline gap-3 rounded px-1 py-1 text-[11px] hover:bg-surface-3">
                  <span className="w-28 shrink-0 font-mono font-semibold text-accent-2">{version}</span>
                  <span className="w-16 shrink-0 text-muted">{layout}</span>
                  <span className="text-dim">{notes}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-dim">
              La detección es automática por firma y, si no coincide, prueba todos los layouts. Los clientes
              personalizados de OTClient con sprites extendidos o canal alpha también se detectan.
            </p>
          </Section>

          <Section title="Recursos" defaultOpen>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void window.api.shell.openExternal('https://otservers.online/tibia-clients')}>
                <ExternalLink className="size-3.5" /> Descargar clientes
              </Button>
              <Button size="sm" onClick={() => void window.api.shell.openExternal('https://spritework.otservers.online/')}>
                <ExternalLink className="size-3.5" /> Editor web original
              </Button>
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-2 text-[10.5px] leading-relaxed text-dim">
              <Layers className="mt-0.5 size-3.5 shrink-0 text-muted" />
              <span>
                Núcleo de lectura/escritura derivado de <span className="text-muted">OpenTibia Tools</span> (ISC).
                Los archivos de cliente no se incluyen ni se distribuyen con la aplicación.
              </span>
            </div>
          </Section>

          <Section title="Teclas del editor de sprites" defaultOpen={false}>
            <div className="flex flex-col gap-1 text-[11.5px] text-muted">
              <span><kbd className="font-mono text-fg">B</kbd> lápiz · <kbd className="font-mono text-fg">E</kbd> borrador · <kbd className="font-mono text-fg">G</kbd> relleno · <kbd className="font-mono text-fg">I</kbd> cuentagotas</span>
              <span>Clic derecho pinta con borrador. Ctrl+Z / Ctrl+Y dentro del editor.</span>
            </div>
          </Section>
        </div>

        <div className="mt-5 flex items-center gap-2 text-[10.5px] text-dim">
          <Keyboard className="size-3.5" />
          Todos los atajos funcionan con la ventana enfocada.
          <FolderOpen className="ml-auto size-3.5" />
          <span>Sin telemetría · 100% offline</span>
        </div>
      </div>
    </div>
  )
}
