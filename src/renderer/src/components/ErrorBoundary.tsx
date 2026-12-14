import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

interface Props {
  children: ReactNode
  /** Reset the boundary when this value changes (tab id, revision…). */
  resetKey?: string | number
}

interface State {
  error: Error | null
}

/** Keeps a rendering failure inside one panel instead of blanking the whole editor. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[spritework] panel crashed', error, info.componentStack)
  }

  componentDidUpdate(prev: Props): void {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <AlertTriangle className="size-8 text-warn" />
        <div>
          <h3 className="text-[13px] font-semibold text-fg">Este panel falló</h3>
          <p className="mt-1 max-w-md text-[11.5px] leading-relaxed text-muted">
            El resto de la aplicación sigue funcionando y tus cambios no se han perdido. Puedes reintentar o cambiar de
            pestaña.
          </p>
        </div>
        <pre className="max-h-32 w-full max-w-lg overflow-auto rounded-md border border-line bg-surface px-3 py-2 text-left font-mono text-[10px] whitespace-pre-wrap text-dim">
          {this.state.error.message}
        </pre>
        <button
          onClick={() => this.setState({ error: null })}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[12px] font-medium text-white hover:bg-accent/90"
        >
          <RotateCcw className="size-3.5" /> Reintentar
        </button>
      </div>
    )
  }
}
