/**
 * Tibia 11+ `appearances.dat` (protobuf) reader/writer and conversion between the
 * appearance model and the DAT model used by the editor.
 *
 * Schema: Canary `appearances.proto` (field numbers match the official client).
 */
import {
  CATEGORY_KEY,
  FIRST_ID,
  FrameGroupType,
  createFrameGroup,
  spriteCount,
  type AnimationInfo,
  type FrameGroup,
  type ThingCategory,
  type ThingFlags,
  type ThingType,
} from '../core/index.ts'
import {
  fieldBool,
  fieldBytes,
  fieldMessages,
  fieldNumber,
  fieldNumbers,
  readFields,
  toSigned32,
  ProtoWriter,
} from './proto.ts'

export interface AppearancePhase {
  min?: number
  max?: number
}

export interface AppearanceAnimation {
  defaultStartPhase?: number
  synchronized?: boolean
  randomStartPhase?: boolean
  loopType?: number
  loopCount?: number
  phases: AppearancePhase[]
}

export interface AppearanceBox {
  x?: number
  y?: number
  width?: number
  height?: number
}

export interface AppearanceSpriteInfo {
  patternWidth?: number
  patternHeight?: number
  patternDepth?: number
  layers?: number
  spriteIds: number[]
  animation?: AppearanceAnimation
  boundingSquare?: number
  isOpaque?: boolean
  boundingBoxes: AppearanceBox[]
}

export interface AppearanceFrameGroup {
  fixedFrameGroup?: number
  id?: number
  spriteInfo: AppearanceSpriteInfo
}

export interface AppearanceNpcSale {
  name?: Uint8Array
  location?: Uint8Array
  salePrice?: number
  buyPrice?: number
  currencyObjectTypeId?: number
  currencyQuestFlagDisplayName?: Uint8Array
}

/** Every AppearanceFlags field of the official schema (presence aware). */
export interface AppearanceFlags {
  bank?: { waypoints?: number }
  clip?: boolean
  bottom?: boolean
  top?: boolean
  container?: boolean
  cumulative?: boolean
  usable?: boolean
  forceuse?: boolean
  multiuse?: boolean
  write?: { maxTextLength?: number }
  writeOnce?: { maxTextLengthOnce?: number }
  liquidpool?: boolean
  unpass?: boolean
  unmove?: boolean
  unsight?: boolean
  avoid?: boolean
  noMovementAnimation?: boolean
  take?: boolean
  liquidcontainer?: boolean
  hang?: boolean
  hook?: { direction?: number }
  rotate?: boolean
  light?: { brightness?: number; color?: number }
  dontHide?: boolean
  translucent?: boolean
  shift?: { x?: number; y?: number }
  height?: { elevation?: number }
  lyingObject?: boolean
  animateAlways?: boolean
  automap?: { color?: number }
  lenshelp?: { id?: number }
  fullbank?: boolean
  ignoreLook?: boolean
  clothes?: { slot?: number }
  defaultAction?: { action?: number }
  market?: {
    category?: number
    tradeAsObjectId?: number
    showAsObjectId?: number
    restrictToProfession?: number[]
    minimumLevel?: number
  }
  wrap?: boolean
  unwrap?: boolean
  topeffect?: boolean
  npcSaleData?: AppearanceNpcSale[]
  changedToExpire?: { formerObjectTypeId?: number }
  corpse?: boolean
  playerCorpse?: boolean
  cyclopediaItem?: { cyclopediaType?: number }
  ammo?: boolean
  showOffSocket?: boolean
  reportable?: boolean
  upgradeClassification?: { upgradeClassification?: number }
  reverseAddonsEast?: boolean
  reverseAddonsWest?: boolean
  reverseAddonsSouth?: boolean
  reverseAddonsNorth?: boolean
  wearout?: boolean
  clockexpire?: boolean
  expire?: boolean
  expirestop?: boolean
  wrapkit?: boolean
  skillWheelGem?: { gemQualityId?: number; vocationId?: number }
  dualWielding?: boolean
  proficiency?: { proficiencyId?: number }
}

export interface Appearance {
  id: number
  frameGroups: AppearanceFrameGroup[]
  flags?: AppearanceFlags
  name?: Uint8Array
  description?: Uint8Array
}

export interface AppearancesFile {
  objects: Appearance[]
  outfits: Appearance[]
  effects: Appearance[]
  missiles: Appearance[]
}

/** Sprite composition data of one appearance frame group, kept for round-trips. */
export interface AppearanceGroupMeta {
  /** Appearance sprite ids, in file order (frame > z > y > x > layer). */
  spriteIds: number[]
  /** Tile size in 32px units (derived from the sprite sheet layout). */
  width: number
  height: number
  patternX: number
  patternY: number
  patternZ: number
  layers: number
  frames: number
}

/** Extra appearance data that the DAT model cannot hold (kept for round-trips). */
export interface AppearanceExtras {
  name?: Uint8Array
  description?: Uint8Array
  flags?: AppearanceFlags
  boundingSquare?: number
  isOpaque?: boolean
  groups?: AppearanceGroupMeta[]
}

export interface ThingTypeWithAppearance extends ThingType {
  appearance?: AppearanceExtras
}

/** Access to the sheet layout while turning appearances into DAT things. */
export interface AppearanceResolvers {
  /** Tile size in 32px units of the sheet that holds a sprite. */
  tileSize: (spriteId: number) => { width: number; height: number }
  /** DAT piece ids for a composed sprite, in h-major / w-minor order. */
  pieces: (spriteId: number, width: number, height: number) => number[]
}

export interface AppearanceBuildOptions {
  /** Compose a group's pieces into a new appearance sprite id. */
  compose?: (group: FrameGroup, slot: number, width: number, height: number) => number
  /** Whether a group must be recomposed (defaults to true when no original ids exist). */
  isDirty?: (group: FrameGroup, index: number) => boolean
}

const CATEGORY_FIELD: Record<ThingCategory, 'objects' | 'outfits' | 'effects' | 'missiles'> = {
  item: 'objects',
  outfit: 'outfits',
  effect: 'effects',
  missile: 'missiles',
}

const FIELD_CATEGORY: Array<[number, 'objects' | 'outfits' | 'effects' | 'missiles']> = [
  [1, 'objects'],
  [2, 'outfits'],
  [3, 'effects'],
  [4, 'missiles'],
]

// ---------------------------------------------------------------- reading

function readSpriteInfo(data: Uint8Array): AppearanceSpriteInfo {
  const f = readFields(data)
  const info: AppearanceSpriteInfo = {
    patternWidth: fieldNumber(f, 1),
    patternHeight: fieldNumber(f, 2),
    patternDepth: fieldNumber(f, 3),
    layers: fieldNumber(f, 4),
    spriteIds: fieldNumbers(f, 5),
    boundingSquare: fieldNumber(f, 7),
    isOpaque: f.some((x) => x.field === 8) ? fieldBool(f, 8) : undefined,
    boundingBoxes: fieldMessages(f, 9).map(readBox),
  }
  const animation = fieldBytes(f, 6)
  if (animation) info.animation = readAnimation(animation)
  return info
}

function readBox(data: Uint8Array): AppearanceBox {
  const f = readFields(data)
  return { x: fieldNumber(f, 1), y: fieldNumber(f, 2), width: fieldNumber(f, 3), height: fieldNumber(f, 4) }
}

function readAnimation(data: Uint8Array): AppearanceAnimation {
  const f = readFields(data)
  return {
    defaultStartPhase: fieldNumber(f, 1),
    synchronized: f.some((x) => x.field === 2) ? fieldBool(f, 2) : undefined,
    randomStartPhase: f.some((x) => x.field === 3) ? fieldBool(f, 3) : undefined,
    loopType: f.some((x) => x.field === 4) ? toSigned32(fieldNumber(f, 4) ?? 0) : undefined,
    loopCount: fieldNumber(f, 5),
    phases: fieldMessages(f, 6).map((phase) => {
      const p = readFields(phase)
      return { min: fieldNumber(p, 1), max: fieldNumber(p, 2) }
    }),
  }
}

function readFrameGroup(data: Uint8Array): AppearanceFrameGroup {
  const f = readFields(data)
  const info = fieldBytes(f, 3)
  return {
    fixedFrameGroup: fieldNumber(f, 1),
    id: fieldNumber(f, 2),
    spriteInfo: info ? readSpriteInfo(info) : { spriteIds: [], boundingBoxes: [] },
  }
}

function readFlags(data: Uint8Array): AppearanceFlags {
  const f = readFields(data)
  const has = (n: number) => f.some((x) => x.field === n)
  const flag = (n: number) => (has(n) ? fieldBool(f, n) : undefined)
  const message = <T>(n: number, fn: (d: Uint8Array) => T): T | undefined => {
    const m = fieldBytes(f, n)
    return m ? fn(m) : undefined
  }
  const flags: AppearanceFlags = {
    bank: message(1, (d) => ({ waypoints: fieldNumber(readFields(d), 1) })),
    clip: flag(2),
    bottom: flag(3),
    top: flag(4),
    container: flag(5),
    cumulative: flag(6),
    usable: flag(7),
    forceuse: flag(8),
    multiuse: flag(9),
    write: message(10, (d) => ({ maxTextLength: fieldNumber(readFields(d), 1) })),
    writeOnce: message(11, (d) => ({ maxTextLengthOnce: fieldNumber(readFields(d), 1) })),
    liquidpool: flag(12),
    unpass: flag(13),
    unmove: flag(14),
    unsight: flag(15),
    avoid: flag(16),
    noMovementAnimation: flag(17),
    take: flag(18),
    liquidcontainer: flag(19),
    hang: flag(20),
    hook: message(21, (d) => ({ direction: fieldNumber(readFields(d), 1) })),
    rotate: flag(22),
    light: message(23, (d) => {
      const l = readFields(d)
      return { brightness: fieldNumber(l, 1), color: fieldNumber(l, 2) }
    }),
    dontHide: flag(24),
    translucent: flag(25),
    shift: message(26, (d) => {
      const s = readFields(d)
      return { x: fieldNumber(s, 1), y: fieldNumber(s, 2) }
    }),
    height: message(27, (d) => ({ elevation: fieldNumber(readFields(d), 1) })),
    lyingObject: flag(28),
    animateAlways: flag(29),
    automap: message(30, (d) => ({ color: fieldNumber(readFields(d), 1) })),
    lenshelp: message(31, (d) => ({ id: fieldNumber(readFields(d), 1) })),
    fullbank: flag(32),
    ignoreLook: flag(33),
    clothes: message(34, (d) => ({ slot: fieldNumber(readFields(d), 1) })),
    defaultAction: message(35, (d) => ({ action: fieldNumber(readFields(d), 1) })),
    market: message(36, (d) => {
      const m = readFields(d)
      return {
        category: fieldNumber(m, 1),
        tradeAsObjectId: fieldNumber(m, 2),
        showAsObjectId: fieldNumber(m, 3),
        restrictToProfession: fieldNumbers(m, 5).map(toSigned32),
        minimumLevel: fieldNumber(m, 6),
      }
    }),
    wrap: flag(37),
    unwrap: flag(38),
    topeffect: flag(39),
    npcSaleData: fieldMessages(f, 40).map((d) => {
      const n = readFields(d)
      return {
        name: fieldBytes(n, 1),
        location: fieldBytes(n, 2),
        salePrice: fieldNumber(n, 3),
        buyPrice: fieldNumber(n, 4),
        currencyObjectTypeId: fieldNumber(n, 5),
        currencyQuestFlagDisplayName: fieldBytes(n, 6),
      }
    }),
    changedToExpire: message(41, (d) => ({ formerObjectTypeId: fieldNumber(readFields(d), 1) })),
    corpse: flag(42),
    playerCorpse: flag(43),
    cyclopediaItem: message(44, (d) => ({ cyclopediaType: fieldNumber(readFields(d), 1) })),
    ammo: flag(45),
    showOffSocket: flag(46),
    reportable: flag(47),
    upgradeClassification: message(48, (d) => ({ upgradeClassification: fieldNumber(readFields(d), 1) })),
    reverseAddonsEast: flag(49),
    reverseAddonsWest: flag(50),
    reverseAddonsSouth: flag(51),
    reverseAddonsNorth: flag(52),
    wearout: flag(53),
    clockexpire: flag(54),
    expire: flag(55),
    expirestop: flag(56),
    wrapkit: flag(57),
    skillWheelGem: message(58, (d) => {
      const s = readFields(d)
      return { gemQualityId: fieldNumber(s, 1), vocationId: fieldNumber(s, 2) }
    }),
    dualWielding: flag(59),
    proficiency: message(61, (d) => ({ proficiencyId: fieldNumber(readFields(d), 1) })),
  }
  // Drop keys that were never present, so `undefined` keeps meaning "absent".
  for (const key of Object.keys(flags) as Array<keyof AppearanceFlags>) {
    if (flags[key] === undefined) delete flags[key]
  }
  if (flags.npcSaleData && flags.npcSaleData.length === 0) delete flags.npcSaleData
  return flags
}

export function readAppearances(data: Uint8Array): AppearancesFile {
  const root = readFields(data)
  const file: AppearancesFile = { objects: [], outfits: [], effects: [], missiles: [] }
  for (const [field, key] of FIELD_CATEGORY) {
    file[key] = fieldMessages(root, field).map((raw) => {
      const f = readFields(raw)
      const appearance: Appearance = {
        id: fieldNumber(f, 1) ?? 0,
        frameGroups: fieldMessages(f, 2).map(readFrameGroup),
      }
      const flags = fieldBytes(f, 3)
      if (flags) appearance.flags = readFlags(flags)
      appearance.name = fieldBytes(f, 4)
      appearance.description = fieldBytes(f, 5)
      return appearance
    })
  }
  return file
}

// ---------------------------------------------------------------- writing

function writeSpriteInfo(info: AppearanceSpriteInfo): ProtoWriter {
  const w = new ProtoWriter()
  w.number(1, info.patternWidth)
    .number(2, info.patternHeight)
    .number(3, info.patternDepth)
    .number(4, info.layers)
  for (const id of info.spriteIds) w.number(5, id)
  if (info.animation) w.message(6, writeAnimation(info.animation))
  w.number(7, info.boundingSquare)
  w.bool(8, info.isOpaque)
  for (const box of info.boundingBoxes) w.message(9, writeBox(box))
  return w
}

function writeBox(box: AppearanceBox): ProtoWriter {
  return new ProtoWriter().number(1, box.x).number(2, box.y).number(3, box.width).number(4, box.height)
}

function writeAnimation(animation: AppearanceAnimation): ProtoWriter {
  const w = new ProtoWriter()
  w.number(1, animation.defaultStartPhase)
  w.bool(2, animation.synchronized)
  w.bool(3, animation.randomStartPhase)
  w.number(4, animation.loopType)
  w.number(5, animation.loopCount)
  for (const phase of animation.phases) {
    w.message(6, new ProtoWriter().number(1, phase.min).number(2, phase.max))
  }
  return w
}

function writeFrameGroup(group: AppearanceFrameGroup): ProtoWriter {
  const w = new ProtoWriter()
  w.number(1, group.fixedFrameGroup)
  w.number(2, group.id)
  w.messageAlways(3, writeSpriteInfo(group.spriteInfo))
  return w
}

function writeFlags(flags: AppearanceFlags): ProtoWriter {
  const w = new ProtoWriter()
  w.message(1, flags.bank ? new ProtoWriter().number(1, flags.bank.waypoints) : undefined)
  w.bool(2, flags.clip)
  w.bool(3, flags.bottom)
  w.bool(4, flags.top)
  w.bool(5, flags.container)
  w.bool(6, flags.cumulative)
  w.bool(7, flags.usable)
  w.bool(8, flags.forceuse)
  w.bool(9, flags.multiuse)
  w.message(10, flags.write ? new ProtoWriter().number(1, flags.write.maxTextLength) : undefined)
  w.message(11, flags.writeOnce ? new ProtoWriter().number(1, flags.writeOnce.maxTextLengthOnce) : undefined)
  w.bool(12, flags.liquidpool)
  w.bool(13, flags.unpass)
  w.bool(14, flags.unmove)
  w.bool(15, flags.unsight)
  w.bool(16, flags.avoid)
  w.bool(17, flags.noMovementAnimation)
  w.bool(18, flags.take)
  w.bool(19, flags.liquidcontainer)
  w.bool(20, flags.hang)
  w.message(21, flags.hook ? new ProtoWriter().number(1, flags.hook.direction) : undefined)
  w.bool(22, flags.rotate)
  w.message(
    23,
    flags.light ? new ProtoWriter().number(1, flags.light.brightness).number(2, flags.light.color) : undefined,
  )
  w.bool(24, flags.dontHide)
  w.bool(25, flags.translucent)
  w.message(26, flags.shift ? new ProtoWriter().number(1, flags.shift.x).number(2, flags.shift.y) : undefined)
  w.message(27, flags.height ? new ProtoWriter().number(1, flags.height.elevation) : undefined)
  w.bool(28, flags.lyingObject)
  w.bool(29, flags.animateAlways)
  w.message(30, flags.automap ? new ProtoWriter().number(1, flags.automap.color) : undefined)
  w.message(31, flags.lenshelp ? new ProtoWriter().number(1, flags.lenshelp.id) : undefined)
  w.bool(32, flags.fullbank)
  w.bool(33, flags.ignoreLook)
  w.message(34, flags.clothes ? new ProtoWriter().number(1, flags.clothes.slot) : undefined)
  w.message(35, flags.defaultAction ? new ProtoWriter().number(1, flags.defaultAction.action) : undefined)
  if (flags.market) {
    const m = new ProtoWriter()
    m.number(1, flags.market.category)
      .number(2, flags.market.tradeAsObjectId)
      .number(3, flags.market.showAsObjectId)
    for (const profession of flags.market.restrictToProfession ?? []) m.number(5, profession)
    m.number(6, flags.market.minimumLevel)
    w.message(36, m)
  }
  w.bool(37, flags.wrap)
  w.bool(38, flags.unwrap)
  w.bool(39, flags.topeffect)
  for (const npc of flags.npcSaleData ?? []) {
    const n = new ProtoWriter()
    n.bytesField(1, npc.name)
      .bytesField(2, npc.location)
      .number(3, npc.salePrice)
      .number(4, npc.buyPrice)
      .number(5, npc.currencyObjectTypeId)
      .bytesField(6, npc.currencyQuestFlagDisplayName)
    w.message(40, n)
  }
  w.message(
    41,
    flags.changedToExpire
      ? new ProtoWriter().number(1, flags.changedToExpire.formerObjectTypeId)
      : undefined,
  )
  w.bool(42, flags.corpse)
  w.bool(43, flags.playerCorpse)
  w.message(
    44,
    flags.cyclopediaItem ? new ProtoWriter().number(1, flags.cyclopediaItem.cyclopediaType) : undefined,
  )
  w.bool(45, flags.ammo)
  w.bool(46, flags.showOffSocket)
  w.bool(47, flags.reportable)
  w.message(
    48,
    flags.upgradeClassification
      ? new ProtoWriter().number(1, flags.upgradeClassification.upgradeClassification)
      : undefined,
  )
  w.bool(49, flags.reverseAddonsEast)
  w.bool(50, flags.reverseAddonsWest)
  w.bool(51, flags.reverseAddonsSouth)
  w.bool(52, flags.reverseAddonsNorth)
  w.bool(53, flags.wearout)
  w.bool(54, flags.clockexpire)
  w.bool(55, flags.expire)
  w.bool(56, flags.expirestop)
  w.bool(57, flags.wrapkit)
  w.message(
    58,
    flags.skillWheelGem
      ? new ProtoWriter().number(1, flags.skillWheelGem.gemQualityId).number(2, flags.skillWheelGem.vocationId)
      : undefined,
  )
  w.bool(59, flags.dualWielding)
  w.message(61, flags.proficiency ? new ProtoWriter().number(1, flags.proficiency.proficiencyId) : undefined)
  return w
}

function writeAppearance(appearance: Appearance): ProtoWriter {
  const w = new ProtoWriter()
  w.number(1, appearance.id)
  for (const group of appearance.frameGroups) w.message(2, writeFrameGroup(group))
  if (appearance.flags) w.messageAlways(3, writeFlags(appearance.flags))
  w.bytesField(4, appearance.name)
  w.bytesField(5, appearance.description)
  return w
}

export function writeAppearances(file: AppearancesFile): Uint8Array {
  const w = new ProtoWriter()
  for (const [field, key] of FIELD_CATEGORY) {
    for (const appearance of file[key]) w.message(field, writeAppearance(appearance))
  }
  return w.toBytes()
}

// ------------------------------------------------------- DAT <-> appearance

const str = (bytes?: Uint8Array) => (bytes ? new TextDecoder().decode(bytes) : undefined)
const bytes = (value?: string) => (value ? new TextEncoder().encode(value) : undefined)

/** Convert appearance flags into the canonical DAT flags used by the editor. */
export function flagsFromAppearance(af: AppearanceFlags | undefined): ThingFlags {
  const out: ThingFlags = {}
  if (!af) return out
  if (af.bank) out.ground = af.bank.waypoints ?? 0
  if (af.clip) out.groundBorder = true
  if (af.bottom) out.onBottom = true
  if (af.top) out.onTop = true
  if (af.container) out.container = true
  if (af.cumulative) out.stackable = true
  if (af.forceuse) out.forceUse = true
  if (af.multiuse) out.multiUse = true
  if (af.write) out.writable = af.write.maxTextLength ?? 0
  if (af.writeOnce) out.writableOnce = af.writeOnce.maxTextLengthOnce ?? 0
  if (af.liquidcontainer) out.fluidContainer = true
  if (af.liquidpool) out.fluid = true
  if (af.unpass) out.unpassable = true
  if (af.unmove) out.unmoveable = true
  if (af.avoid) out.blockPathfind = true
  if (af.unsight) out.blockMissile = true
  if (af.noMovementAnimation) out.noMoveAnimation = true
  if (af.take) out.pickupable = true
  if (af.hang) out.hangable = true
  if (af.hook?.direction === 1) out.hookSouth = true
  if (af.hook?.direction === 2) out.hookEast = true
  if (af.rotate) out.rotatable = true
  if (af.light) out.light = { level: af.light.brightness ?? 0, color: af.light.color ?? 0 }
  if (af.dontHide) out.dontHide = true
  if (af.translucent) out.translucent = true
  if (af.shift) out.offset = { x: af.shift.x ?? 0, y: af.shift.y ?? 0 }
  if (af.height) out.elevation = af.height.elevation ?? 0
  if (af.lyingObject) out.lyingObject = true
  if (af.animateAlways) out.animateAlways = true
  if (af.automap) out.minimap = af.automap.color ?? 0
  if (af.lenshelp) out.lensHelp = af.lenshelp.id ?? 0
  if (af.fullbank) out.fullGround = true
  if (af.ignoreLook) out.ignoreLook = true
  if (af.clothes) out.cloth = af.clothes.slot ?? 0
  if (af.defaultAction) out.defaultAction = af.defaultAction.action ?? 0
  if (af.market) {
    out.market = {
      category: af.market.category ?? 0,
      tradeAs: af.market.tradeAsObjectId ?? 0,
      showAs: af.market.showAsObjectId ?? 0,
      name: '',
      restrictVocation: af.market.restrictToProfession?.length
        ? af.market.restrictToProfession.reduce((mask, vocation) => (vocation >= 0 ? mask | (1 << vocation) : mask), 0)
        : 0,
      requiredLevel: af.market.minimumLevel ?? 0,
    }
  }
  if (af.wrap) out.wrappable = true
  if (af.unwrap) out.unwrappable = true
  if (af.topeffect) out.topEffect = true
  if (af.usable) out.usable = true
  return out
}

/** Convert DAT flags into appearance flags, preserving unrepresentable extras from `base`. */
export function flagsToAppearance(flags: ThingFlags, base?: AppearanceFlags): AppearanceFlags {
  const out: AppearanceFlags = { ...(base ?? {}) }
  const set = (key: keyof AppearanceFlags, value: unknown) => {
    if (value === undefined) delete out[key]
    else (out as Record<string, unknown>)[key] = value
  }
  set('bank', flags.ground !== undefined ? { waypoints: flags.ground } : undefined)
  set('clip', flags.groundBorder || undefined)
  set('bottom', flags.onBottom || undefined)
  set('top', flags.onTop || undefined)
  set('container', flags.container || undefined)
  set('cumulative', flags.stackable || undefined)
  set('forceuse', flags.forceUse || undefined)
  set('multiuse', flags.multiUse || undefined)
  set('write', flags.writable !== undefined ? { maxTextLength: flags.writable } : undefined)
  set('writeOnce', flags.writableOnce !== undefined ? { maxTextLengthOnce: flags.writableOnce } : undefined)
  set('liquidcontainer', flags.fluidContainer || undefined)
  set('liquidpool', flags.fluid || undefined)
  set('unpass', flags.unpassable || undefined)
  set('unmove', flags.unmoveable || undefined)
  set('avoid', flags.blockPathfind || undefined)
  set('unsight', flags.blockMissile || undefined)
  set('noMovementAnimation', flags.noMoveAnimation || undefined)
  set('take', flags.pickupable || undefined)
  set('hang', flags.hangable || undefined)
  if (flags.hookSouth) set('hook', { direction: 1 })
  else if (flags.hookEast) set('hook', { direction: 2 })
  else set('hook', undefined)
  set('rotate', flags.rotatable || undefined)
  set('light', flags.light ? { brightness: flags.light.level, color: flags.light.color } : undefined)
  set('dontHide', flags.dontHide || undefined)
  set('translucent', flags.translucent || undefined)
  set('shift', flags.offset ? { x: flags.offset.x, y: flags.offset.y } : undefined)
  set('height', flags.elevation !== undefined ? { elevation: flags.elevation } : undefined)
  set('lyingObject', flags.lyingObject || undefined)
  set('animateAlways', flags.animateAlways || undefined)
  set('automap', flags.minimap !== undefined ? { color: flags.minimap } : undefined)
  set('lenshelp', flags.lensHelp !== undefined ? { id: flags.lensHelp } : undefined)
  set('fullbank', flags.fullGround || undefined)
  set('ignoreLook', flags.ignoreLook || undefined)
  set('clothes', flags.cloth !== undefined ? { slot: flags.cloth } : undefined)
  set('defaultAction', flags.defaultAction !== undefined ? { action: flags.defaultAction } : undefined)
  if (flags.market) {
    set('market', {
      category: flags.market.category,
      tradeAsObjectId: flags.market.tradeAs,
      showAsObjectId: flags.market.showAs,
      restrictToProfession: flags.market.restrictVocation
        ? [0, 1, 2, 3, 4, 5].filter((v) => flags.market!.restrictVocation & (1 << v))
        : [],
      minimumLevel: flags.market.requiredLevel
    })
  } else set('market', undefined)
  set('wrap', flags.wrappable || undefined)
  set('unwrap', flags.unwrappable || undefined)
  set('topeffect', flags.topEffect || undefined)
  set('usable', flags.usable || undefined)
  return out
}

export function appearanceToThing(
  appearance: Appearance,
  category: ThingCategory,
  resolve: AppearanceResolvers,
): ThingTypeWithAppearance {
  const meta: AppearanceGroupMeta[] = []
  const groups: FrameGroup[] = appearance.frameGroups.map((fg) => {
    const info = fg.spriteInfo
    const patternX = info.patternWidth ?? 1
    const patternY = info.patternHeight ?? 1
    const patternZ = info.patternDepth ?? 1
    const layers = info.layers ?? 1
    const animatedFrames = info.animation?.phases.length ?? 0
    const perFrame = patternX * patternY * patternZ * layers
    const frames = Math.max(1, animatedFrames || Math.floor(info.spriteIds.length / Math.max(1, perFrame)))
    const slots = info.spriteIds.slice(0, perFrame * frames)
    while (slots.length < perFrame * frames) slots.push(0)
    const first = slots.find((id) => id > 0) ?? 0
    const tile = first ? resolve.tileSize(first) : { width: 1, height: 1 }
    const sprites: number[] = []
    for (const spriteId of slots) {
      if (!spriteId) {
        for (let i = 0; i < tile.width * tile.height; i++) sprites.push(0)
      } else {
        sprites.push(...resolve.pieces(spriteId, tile.width, tile.height))
      }
    }
    meta.push({
      spriteIds: slots,
      width: tile.width,
      height: tile.height,
      patternX,
      patternY,
      patternZ,
      layers,
      frames,
    })
    const group: FrameGroup = createFrameGroup({
      type: fg.fixedFrameGroup === 1 ? FrameGroupType.Moving : FrameGroupType.Idle,
      width: tile.width,
      height: tile.height,
      layers,
      patternX,
      patternY,
      patternZ,
      frames,
      exactSize: info.boundingSquare ?? tile.width * 32,
      sprites,
    })
    if (frames > 1) {
      const phases = info.animation?.phases ?? []
      const loopType = info.animation?.loopType ?? 0
      group.animation = {
        mode: info.animation?.synchronized ? 1 : 0,
        loopCount: loopType === -1 ? -1 : loopType === 1 ? (info.animation?.loopCount ?? 0) : 0,
        startFrame: info.animation?.randomStartPhase ? -1 : (info.animation?.defaultStartPhase ?? 0),
        durations: Array.from({ length: frames }, (_, i) => ({
          min: phases[i]?.min ?? 100,
          max: phases[i]?.max ?? phases[i]?.min ?? 100,
        })),
      }
    }
    return group
  })
  if (!groups.length) groups.push(createFrameGroup())
  const thing: ThingTypeWithAppearance = {
    id: appearance.id,
    category,
    flags: flagsFromAppearance(appearance.flags),
    groups,
  }
  thing.appearance = {
    name: appearance.name,
    description: appearance.description,
    flags: appearance.flags,
    boundingSquare: appearance.frameGroups[0]?.spriteInfo.boundingSquare,
    isOpaque: appearance.frameGroups[0]?.spriteInfo.isOpaque,
    groups: meta,
  }
  return thing
}

export function thingToAppearance(
  thing: ThingType & { appearance?: AppearanceExtras },
  category: ThingCategory,
  previous?: Appearance,
  options: AppearanceBuildOptions = {},
): Appearance {
  const extras = thing.appearance
  const frameGroups: AppearanceFrameGroup[] = thing.groups.map((group, index) => {
    const original = extras?.groups?.[index]
    const width = original?.width ?? group.width
    const height = original?.height ?? group.height
    const slots = group.patternX * group.patternY * group.patternZ * group.layers * group.frames
    const dirty =
      options.isDirty?.(group, index) ??
      (!original ||
        original.patternX !== group.patternX ||
        original.patternY !== group.patternY ||
        original.patternZ !== group.patternZ ||
        original.layers !== group.layers ||
        original.frames !== group.frames ||
        original.width !== group.width ||
        original.height !== group.height)
    let spriteIds: number[]
    if (!dirty && original) {
      spriteIds = original.spriteIds.slice(0, slots)
    } else if (options.compose) {
      spriteIds = Array.from({ length: slots }, (_, slot) => options.compose!(group, slot, width, height))
    } else {
      // 1x1 tiles map one-to-one; larger fall back to the first piece.
      spriteIds = Array.from(
        { length: slots },
        (_, slot) => group.sprites[slot * width * height] ?? 0,
      )
    }
    while (spriteIds.length < slots) spriteIds.push(0)
    const info: AppearanceSpriteInfo = {
      patternWidth: group.patternX,
      patternHeight: group.patternY,
      patternDepth: group.patternZ,
      layers: group.layers,
      spriteIds: spriteIds.slice(0, slots),
      boundingSquare: group.exactSize || extras?.boundingSquare,
      boundingBoxes: previous?.frameGroups[index]?.spriteInfo.boundingBoxes ?? [],
    }
    if (group.frames > 1) {
      const animation = group.animation
      const loopCount = animation?.loopCount ?? 0
      info.animation = {
        defaultStartPhase: animation && animation.startFrame >= 0 ? animation.startFrame : 0,
        synchronized: (animation?.mode ?? 0) === 1,
        randomStartPhase: animation ? animation.startFrame < 0 : undefined,
        loopType: loopCount === -1 ? -1 : loopCount === 0 ? 0 : 1,
        loopCount: loopCount > 0 ? loopCount : undefined,
        phases: Array.from({ length: group.frames }, (_, i) => ({
          min: animation?.durations[i]?.min ?? 100,
          max: animation?.durations[i]?.max ?? animation?.durations[i]?.min ?? 100,
        })),
      }
    }
    return {
      fixedFrameGroup: category === 'outfit' ? (group.type === FrameGroupType.Moving ? 1 : 0) : 2,
      id: previous?.frameGroups[index]?.id,
      spriteInfo: info,
    }
  })
  return {
    id: thing.id,
    frameGroups,
    flags: flagsToAppearance(thing.flags, extras?.flags ?? previous?.flags),
    name: extras?.name ?? previous?.name,
    description: extras?.description ?? previous?.description,
  }
}

/** Build a complete appearances file from the project's DAT model. */
export function buildAppearances(
  dat: {
    items: Array<ThingType & { appearance?: AppearanceExtras }>
    outfits: Array<ThingType & { appearance?: AppearanceExtras }>
    effects: Array<ThingType & { appearance?: AppearanceExtras }>
    missiles: Array<ThingType & { appearance?: AppearanceExtras }>
  },
  previous?: AppearancesFile,
  options: AppearanceBuildOptions = {},
): AppearancesFile {
  const map = <T extends ThingType & { appearance?: AppearanceExtras }>(
    key: 'objects' | 'outfits' | 'effects' | 'missiles',
    list: T[],
    category: ThingCategory,
  ) => {
    const prev = new Map((previous?.[key] ?? []).map((appearance) => [appearance.id, appearance]))
    return list.map((thing) => thingToAppearance(thing, category, prev.get(thing.id), options))
  }
  return {
    objects: map('objects', dat.items, 'item'),
    outfits: map('outfits', dat.outfits, 'outfit'),
    effects: map('effects', dat.effects, 'effect'),
    missiles: map('missiles', dat.missiles, 'missile'),
  }
}

export { CATEGORY_FIELD, FIRST_ID, CATEGORY_KEY }
