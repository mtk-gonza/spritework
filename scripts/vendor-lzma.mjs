// Converts the AMD modules of lzma-purejs (MIT, (c) 2011-2013 G. Linscott,
// J. Mellado, C. S. Ananian) into ESM TypeScript files under src/shared/lzma.
// Usage: node scripts/vendor-lzma.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'node_modules', 'lzma-purejs')
const out = join(root, 'src', 'shared', 'lzma')

const files = [
  'freeze',
  'makeBuffer',
  'Stream',
  'LZ',
  'LZMA',
  'RangeCoder',
  'Util',
  'LZ/InWindow',
  'LZ/OutWindow',
  'LZ/BinTree',
  'LZMA/Base',
  'LZMA/Decoder',
  'LZMA/Encoder',
  'RangeCoder/BitTreeDecoder',
  'RangeCoder/BitTreeEncoder',
  'RangeCoder/Decoder',
  'RangeCoder/Encoder'
]

const header = `/*!
 * lzma-purejs (MIT License)
 * Copyright (c) 2011 Gary Linscott
 * Copyright (c) 2011-2012 Juan Mellado
 * Copyright (c) 2013 C. Scott Ananian
 *
 * Port of the LZMA SDK by Igor Pavlov (public domain) to JavaScript.
 * Vendored here, converted from AMD to ESM, to decode Tibia 11+ sprite sheets.
 */`

function convert(rel) {
  const text = readFileSync(join(src, 'lib', `${rel}.js`), 'utf8')
  const match = /define\(\s*(\[[^\]]*\])\s*,\s*function\s*\(([^)]*)\)\s*\{/.exec(text)
  if (!match) throw new Error(`unexpected define() in ${rel}`)
  const deps = [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1])
  const params = match[2].trim()
  const bodyStart = match.index + match[0].length
  const bodyEnd = text.lastIndexOf('});')
  if (bodyEnd < bodyStart) throw new Error(`no factory end in ${rel}`)
  const body = text.slice(bodyStart, bodyEnd).trimEnd()

  const imports = deps.map((dep, index) => {
    const target = dep.startsWith('.') ? dep : `./${dep}`
    return `import d${index} from '${target}.ts'`
  })
  const argsList = deps.map((_, index) => `d${index}`).join(', ')
  const factory = params ? `function (${params}) {${body}}` : `function () {${body}}`
  return `${header}\n// @ts-nocheck\n${imports.join('\n')}\n\nconst moduleValue = (${factory})(${argsList})\n\nexport default moduleValue\n`
}

for (const rel of files) {
  const target = join(out, `${rel}.ts`)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, convert(rel))
}
console.log(`wrote ${files.length} files to src/shared/lzma`)
