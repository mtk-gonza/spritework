import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { promises as fs, existsSync, readdirSync } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

if (process.env['SPRITEWORK_DEBUG']) {
  app.commandLine.appendSwitch('remote-debugging-port', '9222')
}

interface ClientFiles {
  kind: 'dat' | 'assets'
  dir: string
  /** Tibia.dat, or appearances.dat for assets clients. */
  datPath: string
  /** Tibia.spr, or catalog-content.json for assets clients. */
  sprPath: string
  cwmPath?: string
  exePath?: string
  assetsDir?: string
  appearancesPath?: string
  catalogPath?: string
}

interface RecentEntry {
  path: string
  label: string
  version?: number
  openedAt: number
}

let mainWindow: BrowserWindow | null = null
/** Client folder passed on the command line (`spritework --client <dir>`). */
let startupClientDir: string | null = null

function parseStartupClient(): void {
  const fromEnv = process.env['SPRITEWORK_CLIENT']
  if (fromEnv && existsSync(fromEnv)) {
    startupClientDir = fromEnv
    return
  }
  const args = process.argv.slice(app.isPackaged ? 1 : 2)
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]
    if (!arg || arg.startsWith('-')) continue
    try {
      if (existsSync(arg)) {
        startupClientDir = arg
        return
      }
    } catch {
      /* ignore */
    }
  }
  const flagIndex = process.argv.indexOf('--client')
  if (flagIndex >= 0) {
    const dir = process.argv[flagIndex + 1]
    if (dir && existsSync(dir)) startupClientDir = dir
  }
}

const recentPath = () => join(app.getPath('userData'), 'recent-clients.json')

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T
  } catch {
    return fallback
  }
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await fs.mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), 'utf8')
  await fs.rename(tmp, file)
}

function findFileCaseInsensitive(dir: string, name: string): string | undefined {
  const target = name.toLowerCase()
  try {
    const entries = readdirSync(dir) as string[]
    for (const entry of entries) {
      if (entry.toLowerCase() === target) return join(dir, entry)
    }
  } catch {
    /* ignore */
  }
  return undefined
}

/** Locate a supported client inside a folder. */
function resolveClient(dir: string): ClientFiles | { error: string } {
  const dat = findFileCaseInsensitive(dir, 'tibia.dat')
  const spr = findFileCaseInsensitive(dir, 'tibia.spr')
  const cwm = findFileCaseInsensitive(dir, 'tibia.cwm')
  const exe = findFileCaseInsensitive(dir, 'tibia.exe')
  if (dat && spr) {
    return { kind: 'dat', dir, datPath: dat, sprPath: spr, cwmPath: cwm, exePath: exe }
  }
  // Tibia 11+ `.assets` folder (either the client folder or the assets folder itself).
  const candidates = [join(dir, 'assets'), dir, join(dir, '..')]
  for (const assetsDir of candidates) {
    const catalog = findFileCaseInsensitive(assetsDir, 'catalog-content.json')
    const appearances = findFileCaseInsensitive(assetsDir, 'appearances.dat')
    if (catalog && appearances) {
      return {
        kind: 'assets',
        dir,
        datPath: appearances,
        sprPath: catalog,
        cwmPath: cwm,
        exePath: exe,
        assetsDir,
        appearancesPath: appearances,
        catalogPath: catalog
      }
    }
  }
  return { error: `No se encontraron Tibia.dat/Tibia.spr ni assets (appearances.dat + catalog-content.json) en ${dir}` }
}

function createWindow(): void {
  const iconCandidates = [
    join(process.resourcesPath, 'icon.png'),
    join(__dirname, '../../resources/icon.png'),
    join(__dirname, '../../build/icon.png')
  ]
  const icon = iconCandidates.find((candidate) => existsSync(candidate))
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1040,
    minHeight: 640,
    show: false,
    frame: false,
    backgroundColor: '#0a0b10',
    title: 'Spritework Desktop',
    ...(icon ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.on('maximize', () => mainWindow?.webContents.send('window:state', { maximized: true }))
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('window:state', { maximized: false }))

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function send(channel: string, ...args: unknown[]): void {
  mainWindow?.webContents.send(channel, ...args)
}

function buildMenu(): void {
  const menu = Menu.buildFromTemplate([
    {
      label: 'Archivo',
      submenu: [
        { label: 'Abrir cliente…', accelerator: 'CmdOrCtrl+O', click: () => send('menu:action', 'open') },
        { type: 'separator' },
        { label: 'Guardar', accelerator: 'CmdOrCtrl+S', click: () => send('menu:action', 'save') },
        { label: 'Guardar como…', accelerator: 'CmdOrCtrl+Shift+S', click: () => send('menu:action', 'saveAs') },
        { type: 'separator' },
        { label: 'Exportar PNG…', accelerator: 'CmdOrCtrl+E', click: () => send('menu:action', 'export') },
        { type: 'separator' },
        { role: 'quit', label: 'Salir' }
      ]
    },
    {
      label: 'Editar',
      submenu: [
        { label: 'Deshacer', accelerator: 'CmdOrCtrl+Z', click: () => send('menu:action', 'undo') },
        { label: 'Rehacer', accelerator: 'CmdOrCtrl+Shift+Z', click: () => send('menu:action', 'redo') },
        { type: 'separator' },
        { label: 'Paleta de comandos', accelerator: 'CmdOrCtrl+Shift+P', click: () => send('menu:action', 'palette') }
      ]
    },
    {
      label: 'Ver',
      submenu: [
        { label: 'Acercar', accelerator: 'CmdOrCtrl+=', click: () => send('menu:action', 'zoomIn') },
        { label: 'Alejar', accelerator: 'CmdOrCtrl+-', click: () => send('menu:action', 'zoomOut') },
        { label: 'Restablecer zoom', accelerator: 'CmdOrCtrl+0', click: () => send('menu:action', 'zoomReset') },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Pantalla completa' },
        { role: 'toggleDevTools', label: 'Herramientas de desarrollo' }
      ]
    },
    {
      label: 'Ayuda',
      submenu: [
        { label: 'Spritework Desktop', click: () => send('menu:action', 'about') },
        { label: 'Sitio original', click: () => void shell.openExternal('https://spritework.otservers.online/') }
      ]
    }
  ])
  Menu.setApplicationMenu(menu)
}

app.whenReady().then(() => {
  parseStartupClient()
  createWindow()
  buildMenu()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

ipcMain.handle('window:control', (_event, action: 'minimize' | 'maximize' | 'close') => {
  if (!mainWindow) return
  if (action === 'minimize') mainWindow.minimize()
  else if (action === 'maximize') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  } else mainWindow.close()
})

ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized() ?? false)

ipcMain.handle('app:startupClient', () => {
  if (!startupClientDir) return null
  const resolved = resolveClient(startupClientDir)
  return 'error' in resolved ? { error: resolved.error } : { client: resolved }
})

ipcMain.handle('dialog:openClient', async () => {
  if (!mainWindow) return { canceled: true }
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Abrir cliente de Tibia',
    properties: ['openDirectory', 'openFile'],
    filters: [{ name: 'Cliente Tibia', extensions: ['dat', 'spr'] }]
  })
  if (result.canceled || !result.filePaths.length) return { canceled: true }
  const chosen = result.filePaths[0]
  const stat = await fs.stat(chosen)
  const dir = stat.isDirectory() ? chosen : dirname(chosen)
  return { canceled: false, client: resolveClient(dir) }
})

ipcMain.handle('client:open', async (_event, dir: string) => {
  const absolute = resolve(dir)
  return resolveClient(absolute)
})

ipcMain.handle('client:read', async (_event, files: ClientFiles) => {
  if (files.kind === 'assets') {
    const [appearances, catalog, cwm] = await Promise.all([
      fs.readFile(files.appearancesPath ?? files.datPath),
      fs.readFile(files.catalogPath ?? files.sprPath, 'utf8'),
      files.cwmPath ? fs.readFile(files.cwmPath) : Promise.resolve(undefined)
    ])
    return {
      kind: 'assets',
      appearances: new Uint8Array(appearances),
      catalog,
      cwm: cwm ? new Uint8Array(cwm) : undefined
    }
  }
  const [dat, spr, cwm] = await Promise.all([
    fs.readFile(files.datPath),
    fs.readFile(files.sprPath),
    files.cwmPath ? fs.readFile(files.cwmPath) : Promise.resolve(undefined)
  ])
  return {
    kind: 'dat',
    dat: new Uint8Array(dat),
    spr: new Uint8Array(spr),
    cwm: cwm ? new Uint8Array(cwm) : undefined
  }
})

/** Read one sprite sheet from an assets folder (path is confined to that folder). */
ipcMain.handle('assets:readSheet', async (_event, payload: { dir: string; file: string }) => {
  const root = resolve(payload.dir)
  const target = resolve(root, payload.file)
  if (target !== root && !target.startsWith(root + sep)) {
    throw new Error('Sprite sheet path escapes the assets folder')
  }
  return new Uint8Array(await fs.readFile(target))
})

ipcMain.handle(
  'client:saveAssets',
  async (
    _event,
    payload: {
      dir: string
      targetDir?: string
      appearances: Uint8Array
      catalog: string
      sheets: Array<{ file: string; data: Uint8Array }>
    }
  ) => {
    const targetDir = payload.targetDir ?? payload.dir
    const assetsDir = resolveClient(payload.dir)
    const sourceFolder = 'error' in assetsDir ? undefined : (assetsDir.assetsDir ?? payload.dir)
    const folder = targetDir !== payload.dir ? targetDir : (sourceFolder ?? payload.dir)
    await fs.mkdir(folder, { recursive: true })
    if (sourceFolder && resolve(sourceFolder) !== resolve(folder)) {
      // "Save as" into a new folder: copy the untouched sheets so the result is complete.
      await fs.cp(sourceFolder, folder, {
        recursive: true,
        filter: (file) => !file.includes('.spritework-backups')
      })
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backup = join(folder, '.spritework-backups', stamp)
    await fs.mkdir(backup, { recursive: true })
    const appearancesPath = join(folder, 'appearances.dat')
    const catalogPath = join(folder, 'catalog-content.json')
    for (const file of [appearancesPath, catalogPath, ...payload.sheets.map((sheet) => join(folder, sheet.file))]) {
      if (existsSync(file)) await fs.copyFile(file, join(backup, basename(file)))
    }
    await fs.writeFile(appearancesPath, payload.appearances)
    await fs.writeFile(catalogPath, payload.catalog, 'utf8')
    for (const sheet of payload.sheets) await fs.writeFile(join(folder, sheet.file), sheet.data)
    return { folder, backup, appearancesPath, catalogPath, sheets: payload.sheets.length }
  }
)

ipcMain.handle(
  'client:save',
  async (_event, payload: { dir: string; datName: string; dat: Uint8Array; sprName: string; sprParts: Uint8Array[] }) => {
    const datPath = join(payload.dir, payload.datName)
    const sprPath = join(payload.dir, payload.sprName)
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backup = join(payload.dir, '.spritework-backups', stamp)
    await fs.mkdir(backup, { recursive: true })
    for (const file of [datPath, sprPath]) {
      if (existsSync(file)) await fs.copyFile(file, join(backup, basename(file)))
    }
    const tmpDat = `${datPath}.tmp`
    const tmpSpr = `${sprPath}.tmp`
    await fs.writeFile(tmpDat, payload.dat)
    await fs.writeFile(tmpSpr, Buffer.concat(payload.sprParts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength))))
    await fs.rename(tmpDat, datPath)
    await fs.rename(tmpSpr, sprPath)
    return { datPath, sprPath, backup }
  }
)

ipcMain.handle('dialog:chooseDir', async (_event, title: string) => {
  if (!mainWindow) return { canceled: true }
  const result = await dialog.showOpenDialog(mainWindow, { title, properties: ['openDirectory', 'createDirectory'] })
  return result.canceled ? { canceled: true } : { canceled: false, dir: result.filePaths[0] }
})

ipcMain.handle(
  'dialog:saveFiles',
  async (_event, opts: { title?: string; defaultPath?: string; files: Array<{ name: string; data: Uint8Array }> }) => {
    if (!mainWindow) return { canceled: true }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: opts.title ?? 'Guardar en carpeta',
      defaultPath: opts.defaultPath,
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths.length) return { canceled: true }
    const dir = result.filePaths[0]
    const written: string[] = []
    for (const file of opts.files) {
      const target = join(dir, file.name)
      await fs.writeFile(target, file.data)
      written.push(target)
    }
    return { canceled: false, dir, written }
  }
)

ipcMain.handle(
  'dialog:saveFile',
  async (
    _event,
    opts: {
      title?: string
      defaultPath?: string
      filters?: Array<{ name: string; extensions: string[] }>
      data: Uint8Array
    }
  ) => {
    if (!mainWindow) return { canceled: true }
    const result = await dialog.showSaveDialog(mainWindow, {
      title: opts.title ?? 'Guardar archivo',
      defaultPath: opts.defaultPath,
      filters: opts.filters
    })
    if (result.canceled || !result.filePath) return { canceled: true }
    await fs.writeFile(result.filePath, opts.data)
    return { canceled: false, path: result.filePath }
  }
)

ipcMain.handle(
  'dialog:openFile',
  async (
    _event,
    opts: { title?: string; filters?: Array<{ name: string; extensions: string[] }> } = {}
  ) => {
    if (!mainWindow) return { canceled: true }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: opts.title ?? 'Abrir archivo',
      properties: ['openFile'],
      filters: opts.filters
    })
    if (result.canceled || !result.filePaths.length) return { canceled: true }
    const path = result.filePaths[0]
    return { canceled: false, path, name: basename(path), data: new Uint8Array(await fs.readFile(path)) }
  }
)

ipcMain.handle('dialog:openImages', async () => {
  if (!mainWindow) return { canceled: true }
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Importar imágenes',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Imágenes', extensions: ['png', 'bmp'] }]
  })
  if (result.canceled) return { canceled: true }
  const files = await Promise.all(
    result.filePaths.map(async (p) => ({ name: basename(p), data: new Uint8Array(await fs.readFile(p)) }))
  )
  return { canceled: false, files }
})

ipcMain.handle('client:resolveDropped', async (_event, paths: string[]) => {
  for (const p of paths) {
    const stat = await fs.stat(p)
    const dir = stat.isDirectory() ? p : dirname(p)
    const client = resolveClient(dir)
    if (!('error' in client)) return { client }
  }
  return { error: 'No se encontró un cliente Tibia.dat + Tibia.spr en los archivos soltados.' }
})

ipcMain.handle('recent:list', async () => readJson<RecentEntry[]>(recentPath(), []))

ipcMain.handle('recent:add', async (_event, entry: RecentEntry) => {
  const list = await readJson<RecentEntry[]>(recentPath(), [])
  const next = [entry, ...list.filter((e) => e.path.toLowerCase() !== entry.path.toLowerCase())].slice(0, 12)
  await writeJson(recentPath(), next)
  return next
})

ipcMain.handle('recent:remove', async (_event, path: string) => {
  const list = await readJson<RecentEntry[]>(recentPath(), [])
  const next = list.filter((e) => e.path.toLowerCase() !== path.toLowerCase())
  await writeJson(recentPath(), next)
  return next
})

ipcMain.handle('shell:openExternal', async (_event, url: string) => {
  if (/^https?:\/\//.test(url)) await shell.openExternal(url)
})
