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


const moduleValue = (function () {
  'use strict';

  // typed array / Buffer compatibility.
  var makeBuffer = function(len) {
      var b = [], i;
      for (i=0; i<len; i++) { b[i] = 0; }
      return b;
  };
  if (typeof(Uint8Array) !== 'undefined') {
    makeBuffer = function(len) { return new Uint8Array(len); };
  } else if (typeof(Buffer) !== 'undefined') {
    makeBuffer = function(len) {
        var b = new Buffer(len);
        b.fill(0); // zero-fill, for consistency
        return b;
    };
  }

  return makeBuffer;})()

export default moduleValue
