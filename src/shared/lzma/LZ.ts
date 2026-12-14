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
import d1 from './LZ/BinTree.ts'
import d2 from './LZ/InWindow.ts'
import d3 from './LZ/OutWindow.ts'

const moduleValue = (function (freeze,BinTree,InWindow,OutWindow) {
  'use strict';
  return freeze({
    BinTree: BinTree,
    InWindow: InWindow,
    OutWindow: OutWindow
  });})(d0, d1, d2, d3)

export default moduleValue
