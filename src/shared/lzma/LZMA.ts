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
import d1 from './LZMA/Decoder.ts'
import d2 from './LZMA/Encoder.ts'

const moduleValue = (function (freeze, Decoder, Encoder) {
  'use strict';
  return freeze({
    Decoder: Decoder,
    Encoder: Encoder
  });})(d0, d1, d2)

export default moduleValue
