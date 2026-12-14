/**
 * Tibia `items.otb` reader/writer.
 *
 * OTB is a binary tree (0xFE start, 0xFF end, 0xFD escape) whose root holds the
 * version and whose children are item nodes. Each item node stores a category
 * byte, a flags u32 and a list of [u8 id][u16 length][data] attributes.
 *
 * The parser keeps the original attribute order and raw bytes, so unknown
 * attributes survive a load/save round-trip.
 */

export const OTB_ATTR_SERVER_ID = 0x10
export const OTB_ATTR_CLIENT_ID = 0x11
export const OTB_ATTR_NAME = 0x12
export const OTB_ATTR_DESCRIPTION = 0x13
export const OTB_ATTR_SPEED = 0x14
export const OTB_ATTR_SLOT = 0x15
export const OTB_ATTR_MAX_ITEMS = 0x16
export const OTB_ATTR_WEIGHT = 0x17
export const OTB_ATTR_WEAPON = 0x18
export const OTB_ATTR_ATTACK = 0x19
export const OTB_ATTR_DEFENSE = 0x1a
export const OTB_ATTR_ARMOR = 0x1b
export const OTB_ATTR_ARTICLE = 0x1c
export const OTB_ATTR_SPRITE_HASH = 0x20
export const OTB_ATTR_MINIMAP_COLOR = 0x21

const NODE_START = 0xfe
const NODE_END = 0xff
const NODE_ESCAPE = 0xfd

export interface OtbAttribute {
  id: number
  data: Uint8Array
}

export interface OtbItem {
  category: number
  flags: number
  attrs: OtbAttribute[]
  serverId: number
  clientId: number
  name?: string
  description?: string
}

export interface OtbVersion {
  major: number
  minor: number
  build: number
  description: string
}

export interface OtbFile {
  signature: number
  version: OtbVersion
  /** Raw root payload (signature + version attribute), preserved verbatim. */
  rootData: Uint8Array
  items: OtbItem[]
}

interface TreeNode {
  type: number
  data: Uint8Array
  children: TreeNode[]
}

function readNode(bytes: Uint8Array, start: number, limit: number): { node: TreeNode; end: number } {
  if (start >= limit || bytes[start] !== NODE_START) {
    throw new Error(`OTB: expected node start at byte ${start}`)
  }
  let p = start + 1
  const body: number[] = []
  const children: TreeNode[] = []
  while (p < limit) {
    const byte = bytes[p++]
    if (byte === NODE_END) break
    if (byte === NODE_START) {
      const child = readNode(bytes, p - 1, limit)
      children.push(child.node)
      p = child.end
    } else if (byte === NODE_ESCAPE) {
      if (p >= limit) throw new Error('OTB: truncated escape sequence')
      body.push(bytes[p++])
    } else {
      body.push(byte)
    }
  }
  return { node: { type: body[0] ?? 0, data: new Uint8Array(body.slice(1)), children }, end: p }
}

function writeNode(writer: number[], node: { type: number; data: Uint8Array; children: TreeNode[] }): void {
  writer.push(NODE_START)
  const push = (byte: number) => {
    if (byte === NODE_START || byte === NODE_END || byte === NODE_ESCAPE) writer.push(NODE_ESCAPE)
    writer.push(byte)
  }
  push(node.type)
  for (const byte of node.data) push(byte)
  for (const child of node.children) writeNode(writer, child)
  writer.push(NODE_END)
}

function u16(data: Uint8Array, offset = 0): number {
  return data[offset] | (data[offset + 1] << 8)
}

function readAttrs(data: Uint8Array): OtbAttribute[] {
  const attrs: OtbAttribute[] = []
  let p = 0
  while (p + 3 <= data.length) {
    const id = data[p]
    const length = u16(data, p + 1)
    if (id === 0) break
    const end = p + 3 + length
    if (end > data.length) throw new Error('OTB: attribute exceeds node data')
    attrs.push({ id, data: data.slice(p + 3, end) })
    p = end
  }
  return attrs
}

function decodeString(data?: Uint8Array): string | undefined {
  if (!data) return undefined
  const end = data.indexOf(0)
  return new TextDecoder().decode(end >= 0 ? data.subarray(0, end) : data)
}

function encodeString(value: string): Uint8Array {
  return new TextEncoder().encode(value)
}

function attrNumber(attrs: OtbAttribute[], id: number): number | undefined {
  const attr = attrs.find((entry) => entry.id === id)
  if (!attr || attr.data.length < 2) return undefined
  return u16(attr.data)
}

export function readOtb(bytes: Uint8Array): OtbFile {
  if (bytes.length < 12) throw new Error('OTB: file is too small')
  const signature = bytes[0] | (bytes[1] << 8) | (bytes[2] << 16) | (bytes[3] << 24)
  if (signature !== 0) throw new Error('OTB: invalid signature')
  const root = readNode(bytes, 4, bytes.length)
  const data = root.node.data
  if (data.length < 3) throw new Error('OTB: empty root node')
  // data[0..4) = inner signature, then attributes.
  let p = 4
  let version: OtbVersion = { major: 0, minor: 0, build: 0, description: '' }
  if (p < data.length && data[p] === 0x01) {
    const size = u16(data, p + 1)
    p += 3
    const end = Math.min(data.length, p + size)
    if (end - p >= 12) {
      const dv = new DataView(data.buffer, data.byteOffset + p, end - p)
      version = {
        major: dv.getUint32(0, true),
        minor: dv.getUint32(4, true),
        build: dv.getUint32(8, true),
        description: decodeString(data.subarray(p + 12, end)) ?? ''
      }
    }
    p = end
  }
  const items: OtbItem[] = []
  for (const child of root.node.children) {
    if (child.data.length < 5) continue
    const flags = child.data[0] | (child.data[1] << 8) | (child.data[2] << 16) | (child.data[3] << 24)
    const attrs = readAttrs(child.data.subarray(4))
    items.push({
      category: child.type,
      flags: flags >>> 0,
      attrs,
      serverId: attrNumber(attrs, OTB_ATTR_SERVER_ID) ?? 0,
      clientId: attrNumber(attrs, OTB_ATTR_CLIENT_ID) ?? 0,
      name: decodeString(attrs.find((entry) => entry.id === OTB_ATTR_NAME)?.data),
      description: decodeString(attrs.find((entry) => entry.id === OTB_ATTR_DESCRIPTION)?.data)
    })
  }
  return { signature, version, rootData: data, items }
}

function numberAttr(id: number, value: number): OtbAttribute {
  return { id, data: new Uint8Array([value & 0xff, (value >> 8) & 0xff]) }
}

export function setOtbNumber(item: OtbItem, id: number, value: number): void {
  const existing = item.attrs.find((attr) => attr.id === id)
  if (existing) existing.data = numberAttr(id, value).data
  else item.attrs.push(numberAttr(id, value))
  if (id === OTB_ATTR_SERVER_ID) item.serverId = value
  if (id === OTB_ATTR_CLIENT_ID) item.clientId = value
}

export function setOtbString(item: OtbItem, id: number, value: string | undefined): void {
  if (value === undefined) {
    item.attrs = item.attrs.filter((attr) => attr.id !== id)
  } else {
    const data = encodeString(value)
    const existing = item.attrs.find((attr) => attr.id === id)
    if (existing) existing.data = data
    else item.attrs.push({ id, data })
  }
  if (id === OTB_ATTR_NAME) item.name = value
  if (id === OTB_ATTR_DESCRIPTION) item.description = value
}

export function writeOtb(file: OtbFile): Uint8Array {
  const out: number[] = [0, 0, 0, 0]
  const rootData = new Uint8Array(file.rootData)
  writeNode(out, {
    type: 0,
    data: rootData,
    children: file.items.map((item) => {
      const body: number[] = []
      const flags = item.flags >>> 0
      body.push(flags & 0xff, (flags >> 8) & 0xff, (flags >> 16) & 0xff, (flags >> 24) & 0xff)
      for (const attr of item.attrs) {
        if (!attr.id) continue
        body.push(attr.id, attr.data.length & 0xff, (attr.data.length >> 8) & 0xff)
        for (const byte of attr.data) body.push(byte)
      }
      body.push(0)
      return { type: item.category & 0xff, data: new Uint8Array(body), children: [] }
    })
  })
  return new Uint8Array(out)
}

/** serverId -> clientId and the reverse, ignoring zero ids. */
export function otbMapping(file: OtbFile): { serverToClient: Map<number, number>; clientToServer: Map<number, number> } {
  const serverToClient = new Map<number, number>()
  const clientToServer = new Map<number, number>()
  for (const item of file.items) {
    if (item.serverId) serverToClient.set(item.serverId, item.clientId)
    if (item.clientId) clientToServer.set(item.clientId, item.serverId)
  }
  return { serverToClient, clientToServer }
}

/** Client ids with no server item pointing at them. */
export function clientIdsMissingFromOtb(file: OtbFile, clientIds: number[]): number[] {
  const { clientToServer } = otbMapping(file)
  return clientIds.filter((id) => !clientToServer.has(id))
}

/**
 * Add a server item for every client id that has none. New server ids follow the
 * client ids (the usual convention for data packs) and reuse the client name/flags.
 */
export function addServerItemsForAll(
  file: OtbFile,
  entries: Array<{ clientId: number; name?: string }>,
  options: { prefix?: string } = {},
): number {
  const { clientToServer } = otbMapping(file)
  let added = 0
  for (const entry of entries) {
    if (clientToServer.has(entry.clientId)) continue
    const item: OtbItem = {
      category: 1,
      flags: 0,
      attrs: [],
      serverId: entry.clientId,
      clientId: entry.clientId,
      name: entry.name
    }
    setOtbNumber(item, OTB_ATTR_SERVER_ID, entry.clientId)
    setOtbNumber(item, OTB_ATTR_CLIENT_ID, entry.clientId)
    if (entry.name) setOtbString(item, OTB_ATTR_NAME, entry.name)
    file.items.push(item)
    clientToServer.set(entry.clientId, entry.clientId)
    added++
  }
  return added
}

/** Client ids present in items.otb but not in the open client. */
export function clientIdsUnknownToClient(file: OtbFile, clientIds: number[]): number[] {
  const known = new Set(clientIds)
  const missing = new Set<number>()
  for (const item of file.items) {
    if (item.clientId && !known.has(item.clientId)) missing.add(item.clientId)
  }
  return [...missing].sort((a, b) => a - b)
}
