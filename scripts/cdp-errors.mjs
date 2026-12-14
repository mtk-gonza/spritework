// Capture runtime errors of the running Electron window, reload it and print exceptions/logs.
// Usage: node scripts/cdp-errors.mjs
const port = process.env.CDP_PORT || '9222'
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
const page = targets.find((t) => t.type === 'page')
if (!page) throw new Error('No page target')

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = reject
})

let id = 0
const pending = new Map()
const errors = []
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id)
    pending.delete(message.id)
    if (message.error) reject(new Error(JSON.stringify(message.error)))
    else resolve(message.result)
    return
  }
  if (message.method === 'Runtime.exceptionThrown') {
    const details = message.params.exceptionDetails
    errors.push({
      kind: 'exception',
      text: details.text,
      stack: (details.stackTrace?.callFrames ?? []).slice(0, 8).map((f) => `${f.url}:${f.lineNumber}:${f.columnNumber} ${f.functionName}`),
      description: details.exception?.description?.slice(0, 800)
    })
  }
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    errors.push({ kind: 'console', args: message.params.args.map((a) => a.value ?? a.description).slice(0, 6) })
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
await send('Page.enable')
await send('Page.reload', { ignoreCache: true })
await new Promise((resolve) => setTimeout(resolve, 6000))
console.log(JSON.stringify(errors, null, 2))
const text = await send('Runtime.evaluate', { expression: 'document.body.innerText.slice(0, 600)', returnByValue: true })
console.log('TEXT:', JSON.stringify(text.result?.value))
ws.close()
