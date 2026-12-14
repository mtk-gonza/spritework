import type { Project, ThingCategory, ThingType } from '@shared/tibia/core/index.ts'
import { SPRITE_SIZE } from '@shared/tibia/core/index.ts'

export interface UsageIndex {
  /** used[spriteId] = 1 when a thing references the sprite. */
  used: Uint8Array
  /** thing count that references each sprite (only filled for referenced sprites). */
  counts: Uint16Array
}

/** Walk every frame group of every thing and mark referenced sprites. */
export function collectUsage(project: Project): UsageIndex {
  const total = project.spr.count
  const used = new Uint8Array(total + 1)
  const counts = new Uint16Array(total + 1)
  for (const category of ['item', 'outfit', 'effect', 'missile'] as const) {
    for (const thing of project.list(category)) {
      for (const group of thing.groups) {
        for (const id of group.sprites) {
          if (!id || id > total) continue
          used[id] = 1
          if (counts[id] < 0xffff) counts[id]++
        }
      }
    }
  }
  return { used, counts }
}

export function unusedSpriteIds(project: Project): number[] {
  const { used } = collectUsage(project)
  const ids: number[] = []
  for (let id = 1; id <= project.spr.count; id++) {
    if (!used[id] && !project.spr.isEmpty(id)) ids.push(id)
  }
  return ids
}

function hashPixels(pixels: Uint8Array): string {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < pixels.length; i++) {
    h1 = Math.imul(h1 ^ pixels[i], 0x01000193)
    h2 = Math.imul(h2 ^ pixels[i], 0x5bd1e995)
  }
  return `${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`
}

export interface DuplicateGroup {
  /** Lowest sprite id, kept when merging. */
  keep: number
  /** Ids that are pixel-identical to `keep`. */
  duplicates: number[]
}

/** Group pixel-identical non-empty sprites. */
export function duplicateSpriteGroups(project: Project, maxGroups = 5000): DuplicateGroup[] {
  const seen = new Map<string, number>()
  const groups = new Map<number, number[]>()
  for (let id = 1; id <= project.spr.count; id++) {
    if (project.spr.isEmpty(id)) continue
    const pixels = project.spr.getPixels(id)
    if (!pixels.some((v, i) => (i & 3) === 3 && v !== 0)) continue
    const key = hashPixels(pixels)
    const first = seen.get(key)
    if (first === undefined) {
      seen.set(key, id)
      continue
    }
    const list = groups.get(first)
    if (list) list.push(id)
    else groups.set(first, [id])
    if (groups.size >= maxGroups) break
  }
  return [...groups.entries()].map(([keep, duplicates]) => ({ keep, duplicates }))
}

export function emptySpriteIds(project: Project): number[] {
  const ids: number[] = []
  for (let id = 1; id <= project.spr.count; id++) if (project.spr.isEmpty(id)) ids.push(id)
  return ids
}

export interface ClientStats {
  sprites: number
  emptySprites: number
  usedSprites: number
  unusedSprites: number
  duplicateSprites: number
  duplicateGroups: number
  things: Record<ThingCategory, number>
  animatedThings: number
  largestThing: { category: ThingCategory; id: number; tiles: number } | null
  longestAnimation: { category: ThingCategory; id: number; frames: number } | null
  mostSpritesThing: { category: ThingCategory; id: number; sprites: number } | null
}

export function clientStats(project: Project): ClientStats {
  const usage = collectUsage(project)
  const dupes = duplicateSpriteGroups(project)
  let empty = 0
  for (let id = 1; id <= project.spr.count; id++) if (project.spr.isEmpty(id)) empty++
  let used = 0
  for (let id = 1; id <= project.spr.count; id++) if (usage.used[id]) used++
  let animatedThings = 0
  let largest: ClientStats['largestThing'] = null
  let longest: ClientStats['longestAnimation'] = null
  let mostSprites: ClientStats['mostSpritesThing'] = null
  const things: Record<ThingCategory, number> = { item: 0, outfit: 0, effect: 0, missile: 0 }
  for (const category of ['item', 'outfit', 'effect', 'missile'] as const) {
    const list = project.list(category)
    things[category] = list.length
    for (const thing of list) {
      const frames = Math.max(0, ...thing.groups.map((g) => (g.frames > 1 ? g.frames : 0)))
      if (frames) animatedThings++
      if (frames && (!longest || frames > longest.frames)) longest = { category, id: thing.id, frames }
      const tiles = Math.max(1, ...thing.groups.map((g) => g.width * g.height))
      if (!largest || tiles > largest.tiles) largest = { category, id: thing.id, tiles }
      const count = thing.groups.reduce((sum, g) => sum + g.sprites.filter(Boolean).length, 0)
      if (!mostSprites || count > mostSprites.sprites) mostSprites = { category, id: thing.id, sprites: count }
    }
  }
  return {
    sprites: project.spr.count,
    emptySprites: empty,
    usedSprites: used,
    unusedSprites: unusedSpriteIds(project).length,
    duplicateSprites: dupes.reduce((sum, g) => sum + g.duplicates.length, 0),
    duplicateGroups: dupes.length,
    things,
    animatedThings,
    largestThing: largest,
    longestAnimation: longest,
    mostSpritesThing: mostSprites
  }
}

export interface SimilarSprite {
  id: number
  score: number
  similarity: number
}

/** Resize any RGBA image to 32×32 (nearest) and compare it against every non-empty sprite. */
export function findSimilarSprites(
  project: Project,
  image: { width: number; height: number; data: Uint8Array },
  options: { limit?: number; minSimilarity?: number } = {}
): SimilarSprite[] {
  const limit = options.limit ?? 48
  const minSimilarity = options.minSimilarity ?? 0.35
  const target = resizeNearest(image.data, image.width, image.height, SPRITE_SIZE)
  const out: SimilarSprite[] = []
  for (let id = 1; id <= project.spr.count; id++) {
    if (project.spr.isEmpty(id)) continue
    const pixels = project.spr.getPixels(id)
    let distance = 0
    let weight = 0
    for (let i = 0; i < target.length; i += 4) {
      const ta = target[i + 3]
      const pa = pixels[i + 3]
      if (!ta && !pa) continue
      const alphaDiff = Math.abs(ta - pa) * 2
      distance += Math.abs(target[i] - pixels[i]) + Math.abs(target[i + 1] - pixels[i + 1]) + Math.abs(target[i + 2] - pixels[i + 2]) + alphaDiff
      weight += 255 * 5
    }
    if (!weight) continue
    const similarity = Math.max(0, 1 - distance / weight)
    if (similarity >= minSimilarity) out.push({ id, score: distance, similarity })
  }
  out.sort((a, b) => b.similarity - a.similarity)
  return out.slice(0, limit)
}

/** Compare two sprites' pixels. */
export function spriteSimilarity(project: Project, a: number, b: number): number {
  const pa = project.spr.getPixels(a)
  const pb = project.spr.getPixels(b)
  let distance = 0
  let weight = 0
  for (let i = 0; i < pa.length; i += 4) {
    if (!pa[i + 3] && !pb[i + 3]) continue
    distance += Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2])
    distance += Math.abs(pa[i + 3] - pb[i + 3]) * 2
    weight += 255 * 5
  }
  return weight ? Math.max(0, 1 - distance / weight) : 0
}

/** Find sprites that look like a given sprite. */
export function similarToSprite(project: Project, id: number, limit = 32): SimilarSprite[] {
  const target = project.spr.getPixels(id)
  const out: SimilarSprite[] = []
  for (let other = 1; other <= project.spr.count; other++) {
    if (other === id || project.spr.isEmpty(other)) continue
    const similarity = spriteSimilarity(project, id, other)
    if (similarity > 0.5) out.push({ id: other, score: 0, similarity })
  }
  out.sort((a, b) => b.similarity - a.similarity)
  return out.slice(0, limit)
}

/** Count sprites referencing each thing, used for the "where used" panel. */
export function thingsUsingSprite(project: Project, spriteId: number, limit = 200): Array<{ category: ThingCategory; thing: ThingType }> {
  const out: Array<{ category: ThingCategory; thing: ThingType }> = []
  if (spriteId < 1) return out
  for (const category of ['item', 'outfit', 'effect', 'missile'] as const) {
    for (const thing of project.list(category)) {
      if (thing.groups.some((g) => g.sprites.includes(spriteId))) {
        out.push({ category, thing })
        if (out.length >= limit) return out
      }
    }
  }
  return out
}

export function resizeNearest(data: Uint8Array, width: number, height: number, size: number): Uint8Array {
  const out = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sx = Math.min(width - 1, Math.floor((x / size) * width))
      const sy = Math.min(height - 1, Math.floor((y / size) * height))
      const si = (sy * width + sx) * 4
      out.set(data.subarray(si, si + 4), (y * size + x) * 4)
    }
  return out
}
