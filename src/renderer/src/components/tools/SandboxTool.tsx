import { useEffect, useMemo, useRef, useState } from 'react'
import { Footprints, Moon, Play, Sun, Zap } from 'lucide-react'
import { renderThing, type Project, type ThingCategory } from '@shared/tibia/core/index.ts'
import { useAppStore } from '../../store/useAppStore'
import { imageToCanvas } from '../../lib/image'
import { Badge, Button, Checkbox, Field, Section, Select } from '../ui'
import { cn } from '../../lib/utils'

const TILE = 32
const VIEW_W = 15
const VIEW_H = 11
const SCALE = 2
const DIRS = ['norte', 'este', 'sur', 'oeste']

interface EffectInstance {
  id: number
  x: number
  y: number
  start: number
}

interface MissileInstance {
  id: number
  fromX: number
  fromY: number
  toX: number
  toY: number
  start: number
  duration: number
}

function firstWithSprites(project: Project, category: ThingCategory, predicate?: (thing: ReturnType<Project['get']>) => boolean): number {
  for (const thing of project.list(category)) {
    if (!thing.groups.some((group) => group.sprites.some(Boolean))) continue
    if (predicate && !predicate(thing)) continue
    return thing.id
  }
  return 0
}

export function SandboxTool() {
  const project = useAppStore((s) => s.project)
  const revision = useAppStore((s) => s.revision)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const [outfitId, setOutfitId] = useState(0)
  const [groundId, setGroundId] = useState(0)
  const [effectId, setEffectId] = useState(0)
  const [missileId, setMissileId] = useState(0)
  const [night, setNight] = useState(0)
  const [autowalk, setAutowalk] = useState(false)
  const [action, setAction] = useState<'effect' | 'missile' | 'both'>('both')
  const [player, setPlayer] = useState({ x: Math.floor(VIEW_W / 2), y: Math.floor(VIEW_H / 2), dir: 2 })
  const playerRef = useRef(player)
  playerRef.current = player
  const movingRef = useRef(0)
  const effectsRef = useRef<EffectInstance[]>([])
  const missilesRef = useRef<MissileInstance[]>([])
  const settingsRef = useRef({ outfitId, groundId, effectId, missileId, night, autowalk, action, project })

  useEffect(() => {
    if (!project) return
    if (!outfitId) setOutfitId(firstWithSprites(project, 'outfit'))
    if (!groundId) setGroundId(firstWithSprites(project, 'item', (thing) => Boolean(thing?.flags.ground !== undefined)))
    if (!effectId) setEffectId(firstWithSprites(project, 'effect'))
    if (!missileId) setMissileId(firstWithSprites(project, 'missile'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project])

  settingsRef.current = { outfitId, groundId, effectId, missileId, night, autowalk, action, project }

  const outfitOptions = useMemo(() => project?.list('outfit').filter((thing) => thing.groups.some((g) => g.sprites.some(Boolean))).slice(0, 300) ?? [], [project])
  const effectOptions = useMemo(() => project?.list('effect').filter((thing) => thing.groups.some((g) => g.sprites.some(Boolean))).slice(0, 300) ?? [], [project])
  const missileOptions = useMemo(() => project?.list('missile').filter((thing) => thing.groups.some((g) => g.sprites.some(Boolean))).slice(0, 300) ?? [], [project])
  const groundOptions = useMemo(
    () => project?.list('item').filter((thing) => thing.flags.ground !== undefined || thing.flags.fullGround).slice(0, 300) ?? [],
    [project]
  )

  useEffect(() => {
    if (!project) return
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = VIEW_W * TILE * SCALE
    canvas.height = VIEW_H * TILE * SCALE
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingEnabled = false
    const cache = new Map<string, HTMLCanvasElement>()
    let raf = 0

    const imageFor = (category: ThingCategory, id: number, frame = 0, patternX = 0): HTMLCanvasElement | null => {
      if (!id) return null
      const key = `${category}:${id}:${frame}:${patternX}`
      const hit = cache.get(key)
      if (hit) return hit
      const thing = project.get(category, id)
      if (!thing) return null
      try {
        const image = renderThing(thing, project.spr, {
          frame,
          patternX,
          outfitColors: category === 'outfit' ? { head: 78, body: 94, legs: 115, feet: 95 } : undefined
        })
        const rendered = imageToCanvas(image, SCALE)
        cache.set(key, rendered)
        return rendered
      } catch {
        return null
      }
    }

    const step = (x: number, y: number, dir: number) => {
      playerRef.current = { x, y, dir }
      setPlayer({ x, y, dir })
      movingRef.current = performance.now()
    }

    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
      const p = playerRef.current
      let dx = 0
      let dy = 0
      let dir = p.dir
      if (event.key === 'w' || event.key === 'ArrowUp') {
        dy = -1
        dir = 0
      } else if (event.key === 'd' || event.key === 'ArrowRight') {
        dx = 1
        dir = 1
      } else if (event.key === 's' || event.key === 'ArrowDown') {
        dy = 1
        dir = 2
      } else if (event.key === 'a' || event.key === 'ArrowLeft') {
        dx = -1
        dir = 3
      } else {
        return
      }
      event.preventDefault()
      step(Math.max(0, Math.min(VIEW_W - 1, p.x + dx)), Math.max(0, Math.min(VIEW_H - 1, p.y + dy)), dir)
    }
    window.addEventListener('keydown', onKey)

    let autoTimer: number | undefined
    if (autowalk) {
      autoTimer = window.setInterval(() => {
        const p = playerRef.current
        const dir = Math.floor(Math.random() * 4)
        const dx = dir === 1 ? 1 : dir === 3 ? -1 : 0
        const dy = dir === 0 ? -1 : dir === 2 ? 1 : 0
        step(Math.max(0, Math.min(VIEW_W - 1, p.x + dx)), Math.max(0, Math.min(VIEW_H - 1, p.y + dy)), dir)
      }, 650)
    }

    const draw = (now: number) => {
      const s = settingsRef.current
      ctx.fillStyle = '#0a0b10'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      const ground = s.groundId ? imageFor('item', s.groundId, 0, 0) : null
      for (let y = 0; y < VIEW_H; y++) {
        for (let x = 0; x < VIEW_W; x++) {
          const px = x * TILE * SCALE
          const py = y * TILE * SCALE
          if (ground) {
            ctx.drawImage(ground, px, py, TILE * SCALE, TILE * SCALE)
          } else {
            ctx.fillStyle = (x + y) % 2 === 0 ? '#151a24' : '#12161f'
            ctx.fillRect(px, py, TILE * SCALE, TILE * SCALE)
          }
          ctx.strokeStyle = 'rgba(255,255,255,0.035)'
          ctx.strokeRect(px + 0.5, py + 0.5, TILE * SCALE - 1, TILE * SCALE - 1)
        }
      }

      // shadow
      const p = playerRef.current
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      ctx.beginPath()
      ctx.ellipse((p.x + 0.5) * TILE * SCALE, (p.y + 0.82) * TILE * SCALE, 18, 7, 0, 0, Math.PI * 2)
      ctx.fill()

      const moving = now - movingRef.current < 320
      const frames = Math.max(1, project.get('outfit', s.outfitId)?.groups[0]?.frames ?? 1)
      const frame = moving && frames > 1 ? Math.floor((now / 140) % frames) : 0
      const outfit = imageFor('outfit', s.outfitId, frame, p.dir)
      if (outfit) {
        const bob = moving ? Math.sin(now / 70) * 1.5 : 0
        ctx.drawImage(outfit, p.x * TILE * SCALE, p.y * TILE * SCALE - 8 + bob)
      }

      for (const effect of effectsRef.current) {
        const thing = project.get('effect', effect.id)
        if (!thing) continue
        const framesE = Math.max(1, thing.groups[0]?.frames ?? 1)
        const delay = thing.groups[0]?.animation?.durations?.[0]?.min ?? 100
        const elapsed = now - effect.start
        const frameE = Math.floor(elapsed / Math.max(30, delay))
        if (frameE >= framesE) continue
        const image = imageFor('effect', effect.id, frameE, 0)
        if (image) ctx.drawImage(image, effect.x * TILE * SCALE, effect.y * TILE * SCALE)
      }
      effectsRef.current = effectsRef.current.filter((effect) => {
        const thing = project.get('effect', effect.id)
        if (!thing) return false
        const framesE = Math.max(1, thing.groups[0]?.frames ?? 1)
        const delay = thing.groups[0]?.animation?.durations?.[0]?.min ?? 100
        return now - effect.start < framesE * Math.max(30, delay)
      })

      for (const missile of missilesRef.current) {
        const thing = project.get('missile', missile.id)
        if (!thing) continue
        const t = Math.min(1, (now - missile.start) / missile.duration)
        const x = missile.fromX + (missile.toX - missile.fromX) * t
        const y = missile.fromY + (missile.toY - missile.fromY) * t
        const dx = missile.toX - missile.fromX
        const dy = missile.toY - missile.fromY
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0
        const framesM = Math.max(1, thing.groups[0]?.frames ?? 1)
        const frameM = Math.floor(t * framesM) % framesM
        const image = imageFor('missile', missile.id, frameM, dir)
        if (image) ctx.drawImage(image, x * TILE * SCALE, y * TILE * SCALE)
      }
      missilesRef.current = missilesRef.current.filter((missile) => now - missile.start < missile.duration + 80)

      if (s.night > 0) {
        ctx.fillStyle = `rgba(4,6,18,${s.night / 100 * 0.78})`
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        const glow = ctx.createRadialGradient(
          (p.x + 0.5) * TILE * SCALE,
          (p.y + 0.5) * TILE * SCALE,
          8,
          (p.x + 0.5) * TILE * SCALE,
          (p.y + 0.5) * TILE * SCALE,
          120
        )
        glow.addColorStop(0, 'rgba(255,214,140,0.28)')
        glow.addColorStop(1, 'rgba(255,214,140,0)')
        ctx.fillStyle = glow
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      }

      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKey)
      if (autoTimer) window.clearInterval(autoTimer)
    }
  }, [project, revision, autowalk])

  const cast = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!project) return
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * VIEW_W)
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * VIEW_H)
    if (x < 0 || y < 0 || x >= VIEW_W || y >= VIEW_H) return
    const p = playerRef.current
    const now = performance.now()
    const s = settingsRef.current
    if ((s.action === 'effect' || s.action === 'both') && s.effectId) effectsRef.current.push({ id: s.effectId, x, y, start: now })
    if ((s.action === 'missile' || s.action === 'both') && s.missileId) {
      const distance = Math.hypot(x - p.x, y - p.y)
      missilesRef.current.push({
        id: s.missileId,
        fromX: p.x,
        fromY: p.y,
        toX: x,
        toY: y,
        start: now,
        duration: Math.max(220, Math.min(900, distance * 130))
      })
    }
  }

  if (!project) return null

  return (
    <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-3">
        <div ref={wrapRef} className="overflow-hidden rounded-xl border border-line-strong bg-black shadow-2xl">
          <canvas
            ref={canvasRef}
            onClick={cast}
            className="block w-full cursor-crosshair"
            style={{ aspectRatio: `${VIEW_W} / ${VIEW_H}` }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-dim">
          <Badge>{VIEW_W} × {VIEW_H} tiles</Badge>
          <span>WASD / flechas para caminar</span>
          <span>· clic = lanzar</span>
          <span className="ml-auto flex items-center gap-1">
            {night > 50 ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />} noche {night}%
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-line bg-surface px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wide text-dim uppercase">Acción al hacer clic</div>
            <div className="mt-1 flex gap-1">
              {(
                [
                  ['effect', 'Efecto'],
                  ['missile', 'Missile'],
                  ['both', 'Ambos']
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setAction(id)}
                  className={cn(
                    'h-6 rounded px-2 text-[11px]',
                    action === id ? 'bg-accent text-white' : 'bg-surface-3 text-muted hover:text-fg'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wide text-dim uppercase">Movimiento</div>
            <div className="mt-1 flex items-center gap-2">
              <Checkbox label="Autowalk" checked={autowalk} onChange={setAutowalk} />
              <Button size="sm" variant="ghost" onClick={() => setPlayer({ x: Math.floor(VIEW_W / 2), y: Math.floor(VIEW_H / 2), dir: 2 })}>
                <Footprints className="size-3.5" /> Centro
              </Button>
            </div>
          </div>
        </div>
      </div>

      <aside className="flex flex-col gap-3">
        <Section title="Personaje">
          <Field label="Outfit">
            <Select value={outfitId} onChange={(e) => setOutfitId(Number(e.target.value))} className="h-8">
              {outfitOptions.map((thing) => (
                <option key={thing.id} value={thing.id}>
                  Outfit {thing.id}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Suelo">
            <Select value={groundId} onChange={(e) => setGroundId(Number(e.target.value))} className="h-8">
              <option value={0}>Tablero de ajedrez</option>
              {groundOptions.map((thing) => (
                <option key={thing.id} value={thing.id}>
                  Item {thing.id}
                </option>
              ))}
            </Select>
          </Field>
        </Section>

        <Section title="Efectos y missiles">
          <Field label="Efecto">
            <Select value={effectId} onChange={(e) => setEffectId(Number(e.target.value))} className="h-8">
              {effectOptions.map((thing) => (
                <option key={thing.id} value={thing.id}>
                  Efecto {thing.id}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Missile">
            <Select value={missileId} onChange={(e) => setMissileId(Number(e.target.value))} className="h-8">
              {missileOptions.map((thing) => (
                <option key={thing.id} value={thing.id}>
                  Missile {thing.id}
                </option>
              ))}
            </Select>
          </Field>
          <Button size="sm" className="mt-2" onClick={() => {
            const p = playerRef.current
            effectsRef.current.push({ id: effectId, x: p.x, y: p.y - 1, start: performance.now() })
          }}>
            <Zap className="size-3.5" /> Probar en el personaje
          </Button>
        </Section>

        <Section title="Iluminación">
          <Field label="Día / noche" hint={`${100 - night}% luz`}>
            <input type="range" min={0} max={100} value={night} onChange={(e) => setNight(Number(e.target.value))} className="accent-accent w-full" />
          </Field>
          <p className="mt-1 text-[10px] leading-relaxed text-dim">
            Aplica una capa de oscuridad y una luz cálida alrededor del personaje, como el ciclo día/noche del cliente.
          </p>
        </Section>

        <Section title="Dirección">
          <div className="grid grid-cols-3 gap-1">
            <span />
            <Button size="sm" variant={player.dir === 0 ? 'primary' : 'subtle'} onClick={() => setPlayer((p) => ({ ...p, dir: 0 }))}>N</Button>
            <span />
            <Button size="sm" variant={player.dir === 3 ? 'primary' : 'subtle'} onClick={() => setPlayer((p) => ({ ...p, dir: 3 }))}>O</Button>
            <Button size="sm" variant="ghost" onClick={() => setPlayer({ x: Math.floor(VIEW_W / 2), y: Math.floor(VIEW_H / 2), dir: 2 })}>
              <Play className="size-3" />
            </Button>
            <Button size="sm" variant={player.dir === 1 ? 'primary' : 'subtle'} onClick={() => setPlayer((p) => ({ ...p, dir: 1 }))}>E</Button>
            <span />
            <Button size="sm" variant={player.dir === 2 ? 'primary' : 'subtle'} onClick={() => setPlayer((p) => ({ ...p, dir: 2 }))}>S</Button>
            <span />
          </div>
          <div className="mt-2 text-center text-[10px] text-dim">Mirando al {DIRS[player.dir]}</div>
        </Section>
      </aside>
    </div>
  )
}
