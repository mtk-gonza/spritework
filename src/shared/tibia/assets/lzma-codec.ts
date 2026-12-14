/**
 * CIP-framed raw LZMA used by Tibia 11+ sprite sheets (`.bmp.lzma`).
 *
 * Layout: [zeros][0x70 0x0A 0xFA 0x80 0x24][7-bit size][pad to 32 bytes]
 *         [5 LZMA props][8-byte compressed size][raw LZMA1 stream]
 */
import LZMA from '../../lzma/LZMA.ts'
import Util from '../../lzma/Util.ts'

const CIP_MARKER = [0x70, 0x0a, 0xfa, 0x80, 0x24]
const HEADER_SIZE = 32

class InputBuffer {
  pos = 0
  size: number
  private data: Uint8Array
  constructor(data: Uint8Array) {
    this.data = data
    this.size = data.length
  }
  readByte(): number {
    return this.pos < this.data.length ? this.data[this.pos++] : -1
  }
  read(buffer: Uint8Array, offset: number, length: number): number {
    let n = 0
    while (n < length && this.pos < this.data.length) buffer[offset + n++] = this.data[this.pos++]
    return n === 0 ? -1 : n
  }
  seek(pos: number): void {
    this.pos = pos
  }
  eof(): boolean {
    return this.pos >= this.data.length
  }
}

class OutputBuffer {
  private chunks: Uint8Array[] = []
  private length = 0
  writeByte(byte: number): void {
    this.chunks.push(new Uint8Array([byte & 0xff]))
    this.length += 1
  }
  write(buffer: Uint8Array, offset: number, count: number): void {
    const slice = buffer.slice(offset, offset + count)
    this.chunks.push(slice)
    this.length += slice.length
  }
  getBuffer(): Uint8Array {
    const out = new Uint8Array(this.length)
    let p = 0
    for (const chunk of this.chunks) {
      out.set(chunk, p)
      p += chunk.length
    }
    return out
  }
}

function asStream(data: Uint8Array): any {
  return new InputBuffer(data)
}

function asOutput(): any {
  return new OutputBuffer()
}

/** Parse the CIP header, returning the LZMA props and the raw stream offset. */
export function parseCipHeader(bytes: Uint8Array): { props: Uint8Array; streamOffset: number; declaredSize: number } {
  let pos = 0
  while (pos < bytes.length && bytes[pos] === 0x00) pos++
  if (pos + 5 > bytes.length) throw new Error('Invalid sprite sheet header')
  // The first non-zero byte plus four more form the CIP marker.
  pos += 5
  let declaredSize = 0
  let shift = 0
  while (pos < bytes.length) {
    const byte = bytes[pos++]
    declaredSize += (byte & 0x7f) * 2 ** shift
    if ((byte & 0x80) === 0) break
    shift += 7
  }
  if (pos + 13 > bytes.length) throw new Error('Invalid sprite sheet header')
  const props = bytes.subarray(pos, pos + 5)
  pos += 5 + 8
  return { props, streamOffset: pos, declaredSize }
}

/** Decompress a CIP-framed LZMA sprite sheet into the inner BMP bytes. */
export function decodeCipLzma(bytes: Uint8Array): Uint8Array {
  const { props, streamOffset } = parseCipHeader(bytes)
  const stream = bytes.subarray(streamOffset)
  const attempt = (size: number): Uint8Array => {
    const header = new Uint8Array(13)
    header.set(props, 0)
    let v = size
    for (let i = 0; i < 8; i++) {
      header[5 + i] = v < 0 ? 0xff : v & 0xff
      v = v < 0 ? -1 : Math.floor(v / 256)
    }
    const file = new Uint8Array(13 + stream.length)
    file.set(header, 0)
    file.set(stream, 13)
    const out = asOutput()
    Util.decompressFile(file, out)
    return out.getBuffer()
  }
  try {
    return attempt(-1)
  } catch {
    // Some writers omit the end marker: the sheet is always 384x384 RGBA plus a BMP header.
    return attempt(384 * 384 * 4 + 122 - 122)
  }
}

function encodeVarint(value: number): number[] {
  const out: number[] = []
  let v = value
  while (v > 0x7f) {
    out.push((v & 0x7f) | 0x80)
    v = Math.floor(v / 128)
  }
  out.push(v)
  return out
}

/** Compress a BMP into a CIP-framed LZMA sprite sheet. */
export function encodeCipLzma(bmp: Uint8Array): Uint8Array {
  const encoder = new LZMA.Encoder()
  encoder.setAlgorithm(1)
  encoder.setDictionarySize(1 << 20)
  encoder.setNumFastBytes(128)
  encoder.setMatchFinder(LZMA.Encoder.EMatchFinderTypeBT4)
  encoder.setLcLpPb(3, 0, 2)
  encoder.setEndMarkerMode(true)
  const out = asOutput()
  encoder.writeCoderProperties(out as never)
  encoder.code(asStream(bmp) as never, out as never, -1, -1, { setProgress() {} })
  const raw = out.getBuffer()
  const props = raw.subarray(0, 5)
  const stream = raw.subarray(5)

  const declared = 13 + stream.length
  const varint = encodeVarint(declared)
  const zeros = HEADER_SIZE - CIP_MARKER.length - varint.length
  if (zeros < 0) throw new Error('Compressed sprite sheet is too large for the CIP header')
  const prefix = new Uint8Array(HEADER_SIZE)
  prefix.set(CIP_MARKER, zeros)
  prefix.set(varint, zeros + CIP_MARKER.length)

  const result = new Uint8Array(HEADER_SIZE + 5 + 8 + stream.length)
  result.set(prefix, 0)
  result.set(props, HEADER_SIZE)
  const dv = new DataView(result.buffer, result.byteOffset, result.byteLength)
  dv.setUint32(HEADER_SIZE + 5, stream.length, true)
  dv.setUint32(HEADER_SIZE + 9, stream.length, true)
  result.set(stream, HEADER_SIZE + 13)
  return result
}
