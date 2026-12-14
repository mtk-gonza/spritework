import { useEffect, useRef, useState } from 'react'
import { ActivityRail } from './components/ActivityRail'
import { Browser } from './components/Browser'
import { CommandPalette } from './components/CommandPalette'
import { Inspector } from './components/Inspector'
import { AboutModal, DropOverlay, LoadingOverlay } from './components/Overlays'
import { SpriteEditor } from './components/SpriteEditor'
import { StatusBar } from './components/StatusBar'
import { TabBar } from './components/TabBar'
import { ThingEditor } from './components/ThingEditor'
import { TitleBar } from './components/TitleBar'
import { Welcome } from './components/Welcome'
import { RecentView, SettingsView } from './components/Views'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ToolsView } from './components/tools/ToolsView'
import { useAppStore } from './store/useAppStore'

export default function App() {
  const project = useAppStore((s) => s.project)
  const activeTab = useAppStore((s) => s.activeTab)
  const tabs = useAppStore((s) => s.tabs)
  const selection = useAppStore((s) => s.selection)
  const loadRecent = useAppStore((s) => s.loadRecent)
  const theme = useAppStore((s) => s.theme)
  const revision = useAppStore((s) => s.revision)
  const category = useAppStore((s) => s.category)
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)

  const tab = tabs.find((t) => t.id === activeTab)

  useEffect(() => {
    void loadRecent()
  }, [loadRecent])

  useEffect(() => {
    document.documentElement.classList.toggle('theme-light', theme === 'light')
  }, [theme])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const result = (await window.api.app.startupClient()) as
          | { client: { dir: string } }
          | { error: string }
          | null
        if (cancelled || !result) return
        const state = useAppStore.getState()
        if ('error' in result) state.notify(result.error, 'error')
        else void state.openClient(result.client.dir)
      } catch {
        /* ignore */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const dispose = window.api.menu.onAction((action) => {
      const state = useAppStore.getState()
      switch (action) {
        case 'open':
          void state.openClientDialog()
          break
        case 'save':
          void state.save()
          break
        case 'saveAs':
          state.setSaveAsOpen(true)
          break
        case 'export':
          if (state.selection) void state.exportThing(state.selection.category, state.selection.id)
          else void state.exportAllSprites()
          break
        case 'undo':
          state.undo()
          break
        case 'redo':
          state.redo()
          break
        case 'palette':
          state.setPalette(true)
          break
        case 'tools':
          state.setRail('tools')
          break
        case 'about':
          state.setAbout(true)
          break
      }
    })
    return dispose
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      const mod = e.ctrlKey || e.metaKey
      const state = useAppStore.getState()
      if ((mod && e.shiftKey && e.key.toLowerCase() === 'p') || (mod && e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        state.setPalette(true)
        return
      }
      if (mod && !e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault()
        void state.openClientDialog()
        return
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (e.shiftKey) state.setSaveAsOpen(true)
        else void state.save()
        return
      }
      if (typing) return
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) state.redo()
        else state.undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        state.redo()
        return
      }
      if (mod && e.key.toLowerCase() === 'w') {
        e.preventDefault()
        state.closeTab(state.activeTab)
        return
      }
      if (mod && e.key.toLowerCase() === 'i') {
        e.preventDefault()
        void window.api.dialog.openImages().then((result) => {
          if (!result.canceled) void state.importSprites(result.files)
        })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      dragDepth.current++
      setDragging(true)
    }
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
    }
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault()
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (dragDepth.current === 0) setDragging(false)
    }
    const onDrop = (e: DragEvent) => {
      e.preventDefault()
      dragDepth.current = 0
      setDragging(false)
      const files = Array.from(e.dataTransfer?.files ?? [])
      const paths = files.map((file) => window.api.pathForFile(file)).filter(Boolean)
      if (paths.length) void useAppStore.getState().openDropped(paths)
    }
    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onDragEnter)
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', onDrop)
    }
  }, [])

  let content: React.ReactNode
  if (!project) {
    content = <Welcome />
  } else if (tab?.kind === 'thing') {
    content = <ThingEditor key={tab.id} category={tab.category as never} thingId={tab.thingId} />
  } else if (activeTab === 'sprites') {
    content = <Browser />
  } else if (activeTab === 'recent') {
    content = <RecentView />
  } else if (activeTab === 'tools') {
    content = <ToolsView />
  } else if (activeTab === 'settings') {
    content = <SettingsView />
  } else {
    content = <Browser />
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-bg">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <ActivityRail />
        <main className="flex min-w-0 flex-1 flex-col">
          <TabBar />
          <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col">
              <ErrorBoundary resetKey={`${activeTab}:${revision}:${category}`}>{content}</ErrorBoundary>
            </div>
            {project && selection && activeTab !== 'tools' && <Inspector />}
          </div>
        </main>
      </div>
      <StatusBar />
      <SpriteEditor />
      <CommandPalette />
      <AboutModal />
      <LoadingOverlay />
      <DropOverlay visible={dragging} />
      <SaveAsDialog />
    </div>
  )
}

function SaveAsDialog() {
  const open = useAppStore((s) => s.saveAsOpen)
  const setOpen = useAppStore((s) => s.setSaveAsOpen)
  const saveAs = useAppStore((s) => s.saveAs)
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onMouseDown={() => setOpen(false)}>
      <div
        className="animate-in w-full max-w-md rounded-xl border border-line-strong bg-surface-2 p-5 shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 className="text-[14px] font-semibold text-fg">Guardar copia del cliente</h2>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
          Se compilarán <span className="font-mono text-fg">Tibia.dat</span> y{' '}
          <span className="font-mono text-fg">Tibia.spr</span> en la carpeta que elijas. El cliente original no se
          modifica.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            className="h-8 rounded-md border border-transparent px-3 text-[12.5px] text-muted hover:bg-surface-3 hover:text-fg"
            onClick={() => setOpen(false)}
          >
            Cancelar
          </button>
          <button
            className="h-8 rounded-md border border-accent/60 bg-accent px-3 text-[12.5px] font-medium text-white hover:bg-accent/85"
            onClick={() => void saveAs()}
          >
            Elegir carpeta…
          </button>
        </div>
      </div>
    </div>
  )
}
