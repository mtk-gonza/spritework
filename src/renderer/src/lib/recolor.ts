import { hexToRgb, rgbToHex, rgbToHsl, hslToRgb, type Rgba } from './pixel'

export interface LookPreset {
  id: string
  name: string
  group: string
  /** Gradient stops from dark to bright. */
  stops: string[]
  /** The look cycles through these hues when animated (fire, energy, rainbow…). */
  animated?: boolean
  /** Degrees of hue movement per frame. */
  speed?: number
}

export const LOOKS: LookPreset[] = [
  // Metals
  { id: 'polished-gold', name: 'Oro pulido', group: 'Metales', stops: ['#3d2a08', '#8a5a12', '#d9a227', '#ffe59a'] },
  { id: 'gold', name: 'Oro', group: 'Metales', stops: ['#3a2606', '#7a4d0c', '#c28c1c', '#f6d365'] },
  { id: 'rose-gold', name: 'Oro rosa', group: 'Metales', stops: ['#3d1f1c', '#8a4a42', '#d98c80', '#ffd5cc'] },
  { id: 'polished-bronze', name: 'Bronce pulido', group: 'Metales', stops: ['#2f1c0c', '#6e4322', '#b87a43', '#e8b98a'] },
  { id: 'copper', name: 'Cobre', group: 'Metales', stops: ['#33170a', '#7a3a1c', '#c26a34', '#f2a66b'] },
  { id: 'silver', name: 'Plata', group: 'Metales', stops: ['#2c3138', '#69727d', '#b8c0cc', '#f3f6fa'] },
  { id: 'polished-steel', name: 'Acero pulido', group: 'Metales', stops: ['#242a31', '#566070', '#9aa6b8', '#e2e9f4'] },
  { id: 'blackened-steel', name: 'Acero ennegrecido', group: 'Metales', stops: ['#0c0d10', '#24262c', '#4a4d56', '#8c909b'] },
  { id: 'obsidian', name: 'Obsidiana', group: 'Metales', stops: ['#07070b', '#1b1a24', '#3b3849', '#736f8a'] },

  // Gems
  { id: 'emerald', name: 'Esmeralda', group: 'Gemas', stops: ['#06251a', '#0f5c3d', '#1fae74', '#8affd4'] },
  { id: 'ruby', name: 'Rubí', group: 'Gemas', stops: ['#2a0509', '#700d1b', '#cf2438', '#ff9aa6'] },
  { id: 'sapphire', name: 'Zafiro', group: 'Gemas', stops: ['#081334', '#122a6b', '#2c58c7', '#9cc2ff'] },
  { id: 'amethyst', name: 'Amatista', group: 'Gemas', stops: ['#1c0a2c', '#43186b', '#8b3fd1', '#e0b6ff'] },
  { id: 'topaz', name: 'Topacio', group: 'Gemas', stops: ['#2c1a04', '#7a4c08', '#d89a1a', '#ffe08a'] },
  { id: 'diamond', name: 'Diamante', group: 'Gemas', stops: ['#253043', '#5b7290', '#a9c2df', '#ffffff'] },

  // Elements
  { id: 'fire', name: 'Fuego', group: 'Elementos', stops: ['#2a0500', '#8a1200', '#ff5a00', '#ffe08a'], animated: true, speed: 18 },
  { id: 'living-fire', name: 'Fuego vivo', group: 'Elementos', stops: ['#2a0500', '#a71b00', '#ff8a00', '#fff3a0'], animated: true, speed: 26 },
  { id: 'ember', name: 'Brasas', group: 'Elementos', stops: ['#1c0603', '#6e1b08', '#d84a11', '#ffc36b'], animated: true, speed: 12 },
  { id: 'ice', name: 'Hielo', group: 'Elementos', stops: ['#04202c', '#0d5b7a', '#3fb6d9', '#c5f6ff'] },
  { id: 'frost', name: 'Escarcha', group: 'Elementos', stops: ['#0b1c2e', '#2a5a7d', '#7fb8d9', '#e8fbff'] },
  { id: 'energy', name: 'Energía', group: 'Elementos', stops: ['#1a0838', '#4a1a9e', '#9b5cff', '#f0d9ff'], animated: true, speed: 30 },
  { id: 'holy', name: 'Sagrado', group: 'Elementos', stops: ['#33280a', '#8a6b18', '#f2d365', '#fffbe0'], animated: true, speed: 10 },
  { id: 'poison', name: 'Veneno', group: 'Elementos', stops: ['#10200a', '#2f5c16', '#69b32c', '#d4ff8a'] },
  { id: 'toxic', name: 'Tóxico', group: 'Elementos', stops: ['#0d1f12', '#235b2c', '#4fbf4a', '#c6ff9e'], animated: true, speed: 16 },
  { id: 'blood', name: 'Sangre', group: 'Elementos', stops: ['#1c0305', '#5c0a10', '#a81b24', '#e86a70'] },
  { id: 'death', name: 'Muerte', group: 'Elementos', stops: ['#100a12', '#2e1f36', '#5c4269', '#a98fbb'] },
  { id: 'earth', name: 'Tierra', group: 'Elementos', stops: ['#1e1408', '#4b3218', '#8c6432', '#d1a86c'] },
  { id: 'arcane', name: 'Arcano', group: 'Elementos', stops: ['#140828', '#3a1470', '#7c45d9', '#d9c2ff'], animated: true, speed: 20 },
  { id: 'rainbow', name: 'Arcoíris', group: 'Elementos', stops: ['#ff3b3b', '#ffb03b', '#7bff3b', '#3bd9ff', '#8b3bff'], animated: true, speed: 45 },
  { id: 'pastel-rainbow', name: 'Arcoíris pastel', group: 'Elementos', stops: ['#ffb3b3', '#ffd9a3', '#c9ffb3', '#b3e8ff', '#d9b3ff'], animated: true, speed: 22 },

  // Scales and hides
  { id: 'green-scales', name: 'Escamas verdes', group: 'Escamas', stops: ['#0a1f0e', '#1f5c25', '#3fa84a', '#a6e8a0'] },
  { id: 'red-scales', name: 'Escamas rojas', group: 'Escamas', stops: ['#220607', '#6b1416', '#bd3234', '#f29a91'] },
  { id: 'black-scales', name: 'Escamas negras', group: 'Escamas', stops: ['#050506', '#1a1a1f', '#3c3c46', '#7a7a8a'] },
  { id: 'blue-scales', name: 'Escamas azules', group: 'Escamas', stops: ['#051426', '#123a63', '#2e6fb5', '#9fd0ff'] },
  { id: 'gold-scales', name: 'Escamas doradas', group: 'Escamas', stops: ['#2b2005', '#6e510d', '#c99a22', '#ffe9a3'] },
  { id: 'venom-scales', name: 'Escamas venenosas', group: 'Escamas', stops: ['#0e1f08', '#2e5c14', '#6bb52c', '#d6ff8a'] },

  // Cloth and wood
  { id: 'royal-velvet', name: 'Terciopelo real', group: 'Telas', stops: ['#1a0518', '#4a0d47', '#8a1f85', '#d97ad4'] },
  { id: 'crimson-cloth', name: 'Tela carmesí', group: 'Telas', stops: ['#240507', '#660d13', '#b51f2c', '#f28a8a'] },
  { id: 'deep-sea', name: 'Mar profundo', group: 'Telas', stops: ['#031420', '#0a3a52', '#177a99', '#7fd4e8'] },
  { id: 'moss', name: 'Musgo', group: 'Telas', stops: ['#0e1508', '#2b3d13', '#5c7822', '#b3cc70'] },
  { id: 'sand', name: 'Arena', group: 'Telas', stops: ['#2b220f', '#6e5a24', '#bda25c', '#f2e2b0'] },
  { id: 'dust', name: 'Polvo', group: 'Telas', stops: ['#1d1a15', '#4a443a', '#8a8172', '#d6cfc2'] },
  { id: 'cool-gray', name: 'Gris frío', group: 'Telas', stops: ['#14171d', '#3a4250', '#7a8698', '#c9d4e2'] },
  { id: 'warm-gray', name: 'Gris cálido', group: 'Telas', stops: ['#1d1814', '#4a4038', '#8a7d70', '#d6cabd'] },

  // Fades (animated)
  { id: 'arcane-glow', name: 'Brillo arcano', group: 'Animados', stops: ['#140828', '#4a1a9e', '#b27aff', '#fff0ff'], animated: true, speed: 18 },
  { id: 'arcane-pulse', name: 'Pulso arcano', group: 'Animados', stops: ['#0e051c', '#3a1470', '#9b5cff', '#e8d4ff'], animated: true, speed: 32 },
  { id: 'holy-glow', name: 'Brillo sagrado', group: 'Animados', stops: ['#2e2408', '#8a6b18', '#ffe08a', '#ffffff'], animated: true, speed: 12 },
  { id: 'blood-glow', name: 'Brillo sangriento', group: 'Animados', stops: ['#1c0305', '#7a0d14', '#e02a35', '#ff9a9a'], animated: true, speed: 16 },
  { id: 'fire-glow', name: 'Brillo de fuego', group: 'Animados', stops: ['#240600', '#8a1c00', '#ff7a00', '#fff0a0'], animated: true, speed: 20 },
  { id: 'frost-glow', name: 'Brillo helado', group: 'Animados', stops: ['#061a26', '#1a5c7a', '#7fdcf2', '#ffffff'], animated: true, speed: 12 },
  { id: 'emerald-fade', name: 'Desvanecido esmeralda', group: 'Animados', stops: ['#06251a', '#1fae74', '#a6ffdc'], animated: true, speed: 14 },
  { id: 'gold-shimmer', name: 'Destello dorado', group: 'Animados', stops: ['#3a2606', '#c28c1c', '#f6d365', '#fffbe0'], animated: true, speed: 22 },
  { id: 'silver-shimmer', name: 'Destello plateado', group: 'Animados', stops: ['#2c3138', '#b8c0cc', '#ffffff'], animated: true, speed: 22 },
  { id: 'ice-shimmer', name: 'Destello de hielo', group: 'Animados', stops: ['#04202c', '#3fb6d9', '#e8fbff'], animated: true, speed: 18 },
  { id: 'toxic-fade', name: 'Desvanecido tóxico', group: 'Animados', stops: ['#0d1f12', '#4fbf4a', '#d4ff8a'], animated: true, speed: 18 },
  { id: 'blood-fade', name: 'Desvanecido sangriento', group: 'Animados', stops: ['#1c0305', '#a81b24', '#f2a0a0'], animated: true, speed: 14 },
  { id: 'dusk-fade', name: 'Desvanecido crepuscular', group: 'Animados', stops: ['#120a1a', '#4a2a5c', '#a07fb5'], animated: true, speed: 10 },
  { id: 'fade-dots', name: 'Puntos fundidos', group: 'Animados', stops: ['#141018', '#5c4a70', '#c9b3e0'], animated: true, speed: 24 }
]

export const LOOK_GROUPS = ['Metales', 'Gemas', 'Elementos', 'Escamas', 'Telas', 'Animados']

export function lookById(id: string): LookPreset | undefined {
  return LOOKS.find((look) => look.id === id)
}

function parseStops(stops: string[]): Array<[number, number, number]> {
  return stops.map((hex) => hexToRgb(hex))
}

function gradientAt(stops: Array<[number, number, number]>, t: number): [number, number, number] {
  if (stops.length === 1) return stops[0]
  const clamped = Math.max(0, Math.min(1, t))
  const scaled = clamped * (stops.length - 1)
  const index = Math.min(stops.length - 2, Math.floor(scaled))
  const f = scaled - index
  const a = stops[index]
  const b = stops[index + 1]
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f)
  ]
}

/** Luminance of a sprite pixel, 0..1. */
function luminance(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

export interface RecolorOptions {
  /** How much of the new look mixes in, 0..1. */
  amount?: number
  /** Keep the darkest outline pixels untouched. */
  keepOutline?: boolean
  /** Animated looks shift their gradient by frame * speed. */
  frame?: number
  /** Use the sprite's own range of light instead of the absolute luminance. */
  stretch?: boolean
}

/** Apply a ready look to an RGBA sprite. Returns a new buffer. */
export function applyLook(pixels: Uint8Array, look: LookPreset, options: RecolorOptions = {}): Uint8Array {
  const { amount = 1, keepOutline = true, frame = 0, stretch = true } = options
  const out = pixels.slice()
  let stops = parseStops(look.stops)
  if (look.animated) {
    const shift = ((frame * (look.speed ?? 20)) / 360) * stops.length
    const rotated = stops.map((_, i) => stops[(i + Math.floor(shift)) % stops.length])
    const frac = shift - Math.floor(shift)
    stops = rotated.map((color, i) => {
      const next = rotated[(i + 1) % rotated.length]
      return [
        Math.round(color[0] + (next[0] - color[0]) * frac),
        Math.round(color[1] + (next[1] - color[1]) * frac),
        Math.round(color[2] + (next[2] - color[2]) * frac)
      ] as [number, number, number]
    })
  }
  let min = 1
  let max = 0
  if (stretch) {
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue
      const l = luminance(pixels[i], pixels[i + 1], pixels[i + 2])
      if (l < min) min = l
      if (l > max) max = l
    }
    if (max - min < 0.08) {
      min = 0
      max = 1
    }
  }
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue
    const l = luminance(pixels[i], pixels[i + 1], pixels[i + 2])
    if (keepOutline && l < 0.16) continue
    const t = stretch ? (l - min) / Math.max(0.001, max - min) : l
    const target = gradientAt(stops, t)
    out[i] = Math.round(pixels[i] + (target[0] - pixels[i]) * amount)
    out[i + 1] = Math.round(pixels[i + 1] + (target[1] - pixels[i + 1]) * amount)
    out[i + 2] = Math.round(pixels[i + 2] + (target[2] - pixels[i + 2]) * amount)
  }
  return out
}

/** Manual hue/saturation/lightness adjustment. */
export function applyManual(
  pixels: Uint8Array,
  options: { hue?: number; saturation?: number; lightness?: number; keepOutline?: boolean }
): Uint8Array {
  const { hue = 0, saturation = 1, lightness = 0, keepOutline = true } = options
  const out = pixels.slice()
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue
    const { h, s, l } = rgbToHsl(out[i], out[i + 1], out[i + 2])
    if (keepOutline && l < 0.16) continue
    const rgb = hslToRgb(h + hue, Math.max(0, Math.min(1, s * saturation)), Math.max(0, Math.min(1, l + lightness)))
    out[i] = rgb[0]
    out[i + 1] = rgb[1]
    out[i + 2] = rgb[2]
  }
  return out
}

/**
 * Pick a look from a color name used by a command such as "recolor item 2160 gold".
 */
export function lookByName(name: string): LookPreset | undefined {
  const query = name.trim().toLowerCase()
  return (
    LOOKS.find((look) => look.id === query) ??
    LOOKS.find((look) => look.name.toLowerCase() === query) ??
    LOOKS.find((look) => look.name.toLowerCase().includes(query) || look.id.includes(query))
  )
}

/** A stable preview gradient for the look cards. */
export function lookGradient(look: LookPreset): string {
  return `linear-gradient(135deg, ${look.stops.join(', ')})`
}

export function lookSwatches(look: LookPreset): string[] {
  return look.stops
}

/** Ramp used to draw a 32×32 preview tile for a look card. */
export function lookPreviewPixels(look: LookPreset, frame = 0): Uint8Array {
  const pixels = new Uint8Array(32 * 32 * 4)
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const base = Math.max(0, 1 - Math.hypot(x - 16, y - 16) / 22)
      const i = (y * 32 + x) * 4
      pixels[i] = Math.round(base * 255)
      pixels[i + 1] = Math.round(base * 255)
      pixels[i + 2] = Math.round(base * 255)
      pixels[i + 3] = 255
    }
  return applyLook(pixels, look, { frame, keepOutline: false })
}

/** Quick color summary for a sprite (used by the recolor panel). */
export function dominantColors(pixels: Uint8Array, max = 8): Rgba[] {
  const counts = new Map<string, { rgba: Rgba; count: number }>()
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue
    const key = `${pixels[i]},${pixels[i + 1]},${pixels[i + 2]}`
    const entry = counts.get(key)
    if (entry) entry.count++
    else counts.set(key, { rgba: [pixels[i], pixels[i + 1], pixels[i + 2], 255], count: 1 })
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, max)
    .map((entry) => entry.rgba)
}

export function colorNameOf(rgba: Rgba): string {
  const hex = rgbToHex(rgba)
  const match = LOOKS.find((look) => look.stops.some((stop) => stop.toLowerCase() === hex.toLowerCase()))
  return match?.name ?? hex
}
