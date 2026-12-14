import { contextBridge, ipcRenderer, webUtils } from 'electron'

const api = {
  pathForFile: (file: File) => webUtils.getPathForFile(file),
  app: {
    startupClient: () => ipcRenderer.invoke('app:startupClient')
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:control', 'minimize'),
    maximize: () => ipcRenderer.invoke('window:control', 'maximize'),
    close: () => ipcRenderer.invoke('window:control', 'close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized') as Promise<boolean>,
    onState: (cb: (state: { maximized: boolean }) => void) => {
      const handler = (_: unknown, state: { maximized: boolean }) => cb(state)
      ipcRenderer.on('window:state', handler)
      return () => {
        ipcRenderer.removeListener('window:state', handler)
      }
    }
  },
  client: {
    openDialog: () => ipcRenderer.invoke('dialog:openClient'),
    open: (dir: string) => ipcRenderer.invoke('client:open', dir),
    read: (files: unknown) => ipcRenderer.invoke('client:read', files),
    save: (payload: unknown) => ipcRenderer.invoke('client:save', payload),
    saveAssets: (payload: unknown) => ipcRenderer.invoke('client:saveAssets', payload),
    readSheet: (dir: string, file: string) => ipcRenderer.invoke('assets:readSheet', { dir, file }),
    resolveDropped: (paths: string[]) => ipcRenderer.invoke('client:resolveDropped', paths)
  },
  dialog: {
    chooseDir: (title: string) => ipcRenderer.invoke('dialog:chooseDir', title),
    saveFiles: (opts: unknown) => ipcRenderer.invoke('dialog:saveFiles', opts),
    saveFile: (opts: unknown) => ipcRenderer.invoke('dialog:saveFile', opts),
    openFile: (opts?: unknown) => ipcRenderer.invoke('dialog:openFile', opts),
    openImages: () => ipcRenderer.invoke('dialog:openImages')
  },
  recent: {
    list: () => ipcRenderer.invoke('recent:list'),
    add: (entry: unknown) => ipcRenderer.invoke('recent:add', entry),
    remove: (path: string) => ipcRenderer.invoke('recent:remove', path)
  },
  shell: {
    openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url)
  },
  menu: {
    onAction: (cb: (action: string) => void) => {
      const handler = (_: unknown, action: string) => cb(action)
      ipcRenderer.on('menu:action', handler)
      return () => {
        ipcRenderer.removeListener('menu:action', handler)
      }
    }
  }
}

contextBridge.exposeInMainWorld('api', api)

export type SpriteworkApi = typeof api
