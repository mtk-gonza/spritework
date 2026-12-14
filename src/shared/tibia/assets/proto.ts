/**
 * Minimal protobuf (proto2) wire reader/writer.
 *
 * Only what the Tibia 11+ appearance files need: varints, length-delimited
 * fields and fixed 32/64-bit values, plus unknown-field skipping.
 */

export const WIRE_VARINT = 0
export const WIRE_FIXED64 = 1
export const WIRE_LENGTH = 2
export const WIRE_START_GROUP = 3
export const WIRE_END_GROUP = 4
export const WIRE_FIXED32 = 5

export interface ProtoField {
  field: number
  wire: number
  /** Numeric value for varint/fixed fields. */
  value: number
  /** Payload for length-delimited fields. */
  bytes?: Uint8Array
}

export function readVarint(data: Uint8Array, start: number): { value: number; pos: number } {
  let value = 0
  let shift = 0
  let pos = start
  while (pos < data.length && shift < 64) {
    const byte = data[pos++]
    value += (byte & 0x7f) * 2 ** shift
    if ((byte & 0x80) === 0) return { value, pos }
    shift += 7
  }
  throw new Error('Truncated protobuf varint')
}

export function toSigned32(value: number): number {
  return value > 0x7fffffff ? (value >>> 0 | 0) : value
}

/** Decode every top-level field of a message. */
export function readFields(data: Uint8Array): ProtoField[] {
  const fields: ProtoField[] = []
  let pos = 0
  while (pos < data.length) {
    const key = readVarint(data, pos)
    pos = key.pos
    const field = Math.floor(key.value / 8)
    const wire = key.value % 8
    if (field <= 0) throw new Error(`Invalid protobuf field number ${field}`)
    if (wire === WIRE_VARINT) {
      const v = readVarint(data, pos)
      pos = v.pos
      fields.push({ field, wire, value: v.value })
    } else if (wire === WIRE_LENGTH) {
      const len = readVarint(data, pos)
      pos = len.pos
      const end = pos + len.value
      if (end > data.length) throw new Error('Truncated protobuf message')
      fields.push({ field, wire, value: len.value, bytes: data.subarray(pos, end) })
      pos = end
    } else if (wire === WIRE_FIXED64) {
      if (pos + 8 > data.length) throw new Error('Truncated protobuf fixed64')
      fields.push({ field, wire, value: 0 })
      pos += 8
    } else if (wire === WIRE_FIXED32) {
      if (pos + 4 > data.length) throw new Error('Truncated protobuf fixed32')
      fields.push({ field, wire, value: 0 })
      pos += 4
    } else if (wire === WIRE_START_GROUP || wire === WIRE_END_GROUP) {
      throw new Error('Protobuf groups are not supported')
    } else {
      throw new Error(`Unknown protobuf wire type ${wire}`)
    }
  }
  return fields
}

/** First value of a repeated/optional field. */
export function fieldNumber(fields: ProtoField[], number: number): number | undefined {
  return fields.find((f) => f.field === number)?.value
}

export function fieldBytes(fields: ProtoField[], number: number): Uint8Array | undefined {
  return fields.find((f) => f.field === number)?.bytes
}

export function fieldMessages(fields: ProtoField[], number: number): Uint8Array[] {
  return fields.filter((f) => f.field === number && f.bytes).map((f) => f.bytes!)
}

export function fieldNumbers(fields: ProtoField[], number: number): number[] {
  return fields.filter((f) => f.field === number).map((f) => f.value)
}

export function fieldBool(fields: ProtoField[], number: number): boolean {
  return (fieldNumber(fields, number) ?? 0) !== 0
}

export class ProtoWriter {
  private bytes: number[] = []

  varint(value: number): this {
    if (!Number.isFinite(value) || value < 0) {
      // Negative numbers use the 10-byte two's complement form.
      let big = BigInt(Math.trunc(value))
      if (big < 0n) big += 1n << 64n
      while (big > 0x7fn) {
        this.bytes.push(Number(big & 0x7fn) | 0x80)
        big >>= 7n
      }
      this.bytes.push(Number(big))
      return this
    }
    let v = Math.trunc(value)
    while (v > 0x7f) {
      this.bytes.push((v & 0x7f) | 0x80)
      v = Math.floor(v / 128)
    }
    this.bytes.push(v)
    return this
  }

  /** Optional uint32/bool/int32 field (omitted when undefined/null). */
  number(field: number, value: number | undefined | null): this {
    if (value === undefined || value === null) return this
    this.varint(field * 8 + WIRE_VARINT)
    this.varint(value)
    return this
  }

  bool(field: number, value: boolean | undefined | null): this {
    if (value === undefined || value === null) return this
    return this.number(field, value ? 1 : 0)
  }

  bytesField(field: number, value: Uint8Array | undefined | null): this {
    if (!value) return this
    this.varint(field * 8 + WIRE_LENGTH)
    this.varint(value.length)
    for (const byte of value) this.bytes.push(byte)
    return this
  }

  message(field: number, value: ProtoWriter | undefined | null): this {
    if (!value) return this
    return this.bytesField(field, value.toBytes())
  }

  /** Embed a message even when empty (for fields that must be present). */
  messageAlways(field: number, value: ProtoWriter): this {
    return this.bytesField(field, value.toBytes())
  }

  string(field: number, value: string | undefined | null): this {
    if (value === undefined || value === null) return this
    return this.bytesField(field, new TextEncoder().encode(value))
  }

  raw(bytes: Uint8Array): this {
    for (const byte of bytes) this.bytes.push(byte)
    return this
  }

  toBytes(): Uint8Array {
    return new Uint8Array(this.bytes)
  }

  get length(): number {
    return this.bytes.length
  }
}
