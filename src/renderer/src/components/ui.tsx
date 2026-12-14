import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { useEffect, useId, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { cn } from '../lib/utils'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle'
type ButtonSize = 'sm' | 'md'

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return (
    <button
      className={cn(
        'focus-ring inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45',
        size === 'sm' ? 'h-7 px-2.5 text-[12px]' : 'h-8 px-3 text-[13px]',
        variant === 'primary' && 'border-accent/60 bg-accent text-white hover:bg-accent/85',
        variant === 'secondary' && 'border-line-strong bg-surface-3 text-fg hover:border-line-strong hover:bg-surface-4',
        variant === 'ghost' && 'border-transparent bg-transparent text-muted hover:bg-surface-3 hover:text-fg',
        variant === 'subtle' && 'border-line bg-surface-2 text-muted hover:bg-surface-3 hover:text-fg',
        variant === 'danger' && 'border-bad/40 bg-bad/10 text-bad hover:bg-bad/20',
        className
      )}
      {...props}
    />
  )
}

export function IconButton({
  label,
  className,
  active,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      title={label}
      aria-label={label}
      className={cn(
        'focus-ring inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-transparent text-muted transition-colors hover:bg-surface-3 hover:text-fg',
        active && 'border-accent/40 bg-accent-soft text-accent-2',
        className
      )}
      {...props}
    />
  )
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex flex-col gap-1', className)}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium tracking-wide text-muted uppercase">{label}</span>
        {hint && <span className="text-[10px] text-dim">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

export function TextInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'focus-ring h-8 w-full rounded-md border border-line bg-surface px-2.5 text-[13px] text-fg placeholder:text-dim focus:border-accent/60',
        className
      )}
      {...props}
    />
  )
}

export function NumberInput({
  value,
  min,
  max,
  onChange,
  disabled,
  className
}: {
  value: number
  min?: number
  max?: number
  onChange: (v: number) => void
  disabled?: boolean
  className?: string
}) {
  return (
    <input
      type="number"
      value={Number.isFinite(value) ? value : 0}
      min={min}
      max={max}
      disabled={disabled}
      onChange={(e) => {
        const v = Number.parseInt(e.target.value, 10)
        if (!Number.isNaN(v)) onChange(v)
      }}
      className={cn(
        'focus-ring h-8 w-full rounded-md border border-line bg-surface px-2.5 font-mono text-[12px] text-fg focus:border-accent/60 disabled:opacity-40',
        className
      )}
    />
  )
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'focus-ring h-8 w-full appearance-none rounded-md border border-line bg-surface px-2.5 text-[13px] text-fg focus:border-accent/60',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
}

export function Checkbox({
  checked,
  onChange,
  label,
  hint,
  disabled
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: ReactNode
  hint?: string
  disabled?: boolean
}) {
  return (
    <label
      className={cn(
        'group flex cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1.5 text-[12.5px] transition-colors hover:bg-surface-3',
        disabled && 'cursor-not-allowed opacity-40'
      )}
    >
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded border transition-colors',
          checked ? 'border-accent bg-accent text-white' : 'border-line-strong bg-surface'
        )}
      >
        {checked && (
          <svg viewBox="0 0 10 8" className="size-2.5 fill-none stroke-current stroke-2">
            <path d="M1 4l2.5 2.5L9 1" />
          </svg>
        )}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint && <span className="shrink-0 font-mono text-[10px] text-dim">{hint}</span>}
    </label>
  )
}

export function Section({
  title,
  children,
  defaultOpen = true,
  right
}: {
  title: string
  children: ReactNode
  defaultOpen?: boolean
  right?: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-line/70 last:border-b-0">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex flex-1 items-center gap-1.5 text-left text-[11px] font-semibold tracking-[0.08em] text-muted uppercase hover:text-fg"
        >
          <ChevronDown className={cn('size-3.5 transition-transform', !open && '-rotate-90')} />
          {title}
        </button>
        {right}
      </div>
      {open && <div className="px-3 pb-3">{children}</div>}
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  width = 'md',
  footer
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: ReactNode
  width?: 'sm' | 'md' | 'lg' | 'xl'
  footer?: ReactNode
}) {
  const titleId = useId()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'animate-in flex max-h-[90vh] w-full flex-col overflow-hidden rounded-xl border border-line-strong bg-surface-2 shadow-2xl shadow-black/60',
          width === 'sm' && 'max-w-md',
          width === 'md' && 'max-w-2xl',
          width === 'lg' && 'max-w-4xl',
          width === 'xl' && 'max-w-6xl'
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5">
          <div>
            <h2 id={titleId} className="text-sm font-semibold text-fg">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-[11.5px] text-muted">{subtitle}</p>}
          </div>
          <IconButton label="Cerrar" onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'good' | 'warn' | 'bad' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase',
        tone === 'neutral' && 'border-line-strong bg-surface-3 text-muted',
        tone === 'accent' && 'border-accent/40 bg-accent-soft text-accent-2',
        tone === 'good' && 'border-good/30 bg-good/10 text-good',
        tone === 'warn' && 'border-warn/30 bg-warn/10 text-warn',
        tone === 'bad' && 'border-bad/30 bg-bad/10 text-bad'
      )}
    >
      {children}
    </span>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-line-strong bg-surface-3 px-1.5 py-0.5 font-mono text-[10px] text-muted">{children}</kbd>
  )
}
