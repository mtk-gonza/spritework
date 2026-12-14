// Minimal Chrome DevTools Protocol driver for local UI checks.
// Usage: node scripts/cdp.mjs screenshot out.png
//        node scripts/cdp.mjs eval "document.body.innerText.slice(0,500)"
import { writeFileSync } from 'node:fs'

const [, , action, ...rest] = process.argv
const port = process.env.CDP_PORT || '9222'
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
const page = targets.find((t) => t.type === 'page' && t.url.includes('index.html')) ?? targets.find((t) => t.type === 'page')
if (!page) throw new Error('No page target')

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = reject
})

let id = 0
const pending = new Map()
const events = []
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id)
    pending.delete(message.id)
    if (message.error) reject(new Error(JSON.stringify(message.error)))
    else resolve(message.result)
  } else if (message.method) {
    events.push(message)
  }
}

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const messageId = ++id
    pending.set(messageId, { resolve, reject })
    ws.send(JSON.stringify({ id: messageId, method, params }))
  })
}

await send('Runtime.enable')
await send('Log.enable')
await send('Page.enable')

if (action === 'screenshot') {
  await send('Page.bringToFront').catch(() => {})
  const result = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(rest[0] ?? 'screenshot.png', Buffer.from(result.data, 'base64'))
  console.log('saved', rest[0] ?? 'screenshot.png')
} else if (action === 'eval') {
  const result = await send('Runtime.evaluate', {
    expression: rest.join(' '),
    returnByValue: true,
    awaitPromise: true
  })
  console.log(JSON.stringify(result.result?.value ?? result, null, 2))
} else if (action === 'click') {
  const result = await send('Runtime.evaluate', {
    expression: `(() => { const el = document.querySelector(${JSON.stringify(rest.join(' '))}); if (!el) return 'not found'; el.click(); return 'clicked'; })()`,
    returnByValue: true
  })
  console.log(result.result?.value)
} else if (action === 'files') {
  const selector = rest[0]
  const paths = rest.slice(1)
  await send('DOM.enable')
  const { root } = await send('DOM.getDocument', { depth: -1 })
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector })
  if (!nodeId) throw new Error('input not found: ' + selector)
  await send('DOM.setFileInputFiles', { files: paths, nodeId })
  console.log('set', paths.length, 'files on', selector)
} else if (action === 'errors') {
  const result = await send('Runtime.evaluate', {
    expression: `JSON.stringify({ text: document.body.innerText.slice(0, 2000), html: document.body.innerHTML.length })`,
    returnByValue: true
  })
  console.log(result.result?.value)
}

const logs = events.filter((e) => e.method === 'Log.entryAdded' || e.method === 'Runtime.consoleAPICalled')
if (logs.length) {
  console.log('--- logs ---')
  for (const entry of logs.slice(-20)) console.log(JSON.stringify(entry.params).slice(0, 400))
}
ws.close()
