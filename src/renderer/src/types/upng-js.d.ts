declare module 'upng-js' {
  export interface UPNGStatic {
    encode(
      imgs: ArrayBuffer[] | Uint8Array[],
      w: number,
      h: number,
      cnum: number,
      dels?: number[]
    ): ArrayBuffer
    decode(buffer: ArrayBuffer): { width: number; height: number; depth: number; ctype: number; frames: unknown[]; data: ArrayBuffer }
    toRGBA8(img: { width: number; height: number; depth: number; ctype: number; frames: unknown[]; data: ArrayBuffer }): ArrayBuffer[]
    compress(img: { width: number; height: number; data: ArrayBuffer }, cnum: number, dels?: number[]): ArrayBuffer
  }
  const UPNG: UPNGStatic
  export default UPNG
}
