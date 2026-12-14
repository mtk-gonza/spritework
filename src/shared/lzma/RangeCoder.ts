/*!
 * lzma-purejs (MIT License)
 * Copyright (c) 2011 Gary Linscott
 * Copyright (c) 2011-2012 Juan Mellado
 * Copyright (c) 2013 C. Scott Ananian
 *
 * Port of the LZMA SDK by Igor Pavlov (public domain) to JavaScript.
 * Vendored here, converted from AMD to ESM, to decode Tibia 11+ sprite sheets.
 */
// @ts-nocheck
import d0 from './freeze.ts'
import d1 from './RangeCoder/BitTreeDecoder.ts'
import d2 from './RangeCoder/BitTreeEncoder.ts'
import d3 from './RangeCoder/Decoder.ts'
import d4 from './RangeCoder/Encoder.ts'

const moduleValue = (function (freeze, BitTreeDecoder,BitTreeEncoder,Decoder,Encoder) {
  'use strict';
  return freeze({
    BitTreeDecoder: BitTreeDecoder,
    BitTreeEncoder: BitTreeEncoder,
    Decoder: Decoder,
    Encoder: Encoder
  });})(d0, d1, d2, d3, d4)

export default moduleValue
