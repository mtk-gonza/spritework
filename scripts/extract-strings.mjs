import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

const dir = 'tmp-test/site'
const files = readdirSync(dir).filter((f) => f.endsWith('.js'))
const seen = new Map()
const noise = /^(use|define|import|export|function|return|const|var|let|if |else|for |class|object|string|number|boolean|undefined|null|true|false|absolute|relative|flex|grid|text-|bg-|border|rounded|hover|active|focus|disabled|group|pointer|w-|h-|size-|max-|min-|p-|m-|gap-|inset-|top-|left-|right-|bottom-|z-|shadow|inline|block|hidden|overflow|truncate|font-|leading-|tracking-|whitespace|select-|cursor-|transition|duration|opacity|translate|rotate|scale|animate|data-|aria-|role|type=|value=|name=|aria)/

for (const file of files) {
  const text = readFileSync(`${dir}/${file}`, 'utf8')
  for (const m of text.matchAll(/"((?:[^"\\]|\\.){2,120})"/g)) {
    let s = m[1]
    if (!/[A-Za-z]/.test(s)) continue
    if (!/ /.test(s)) continue
    if (noise.test(s)) continue
    if (/https?:|\.js\b|\.css\b|px\b|rgba?\(|var\(|__|=>|\{|\}|<|>/.test(s)) continue
    if (/^[a-z-]+$/.test(s)) continue
    s = s.replace(/\\n/g, ' ').trim()
    if (!seen.has(s)) seen.set(s, file)
  }
}

const sorted = [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]))
writeFileSync('tmp-test/site-strings.txt', sorted.map(([s]) => s).join('\n'))
console.log('unique UI strings:', sorted.length)
