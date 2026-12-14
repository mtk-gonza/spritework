import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../lib/utils'

interface VirtualGridProps {
  count: number
  cellWidth: number
  cellHeight: number
  gap?: number
  padding?: number
  className?: string
  renderCell: (index: number) => ReactNode
}

/** Lightweight windowed grid: only visible rows are mounted. */
export function VirtualGrid({ count, cellWidth, cellHeight, gap = 6, padding = 12, className, renderCell }: VirtualGridProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0, scrollTop: 0 })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setViewport((v) => ({ ...v, width: el.clientWidth, height: el.clientHeight }))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const innerWidth = Math.max(0, viewport.width - padding * 2)
  const columns = Math.max(1, Math.floor((innerWidth + gap) / (cellWidth + gap)))
  const rows = Math.ceil(count / columns)
  const rowHeight = cellHeight + gap
  const startRow = Math.max(0, Math.floor((viewport.scrollTop - padding) / rowHeight) - 2)
  const endRow = Math.min(rows, Math.ceil((viewport.scrollTop + viewport.height - padding) / rowHeight) + 2)
  const totalHeight = rows * rowHeight + padding * 2 - gap

  return (
    <div
      ref={ref}
      className={cn('scroll-thin relative min-h-0 flex-1 overflow-auto', className)}
      onScroll={(e) => {
        const scrollTop = e.currentTarget.scrollTop
        setViewport((v) => ({ ...v, scrollTop }))
      }}
    >
      <div style={{ height: totalHeight, position: 'relative' }}>
        {Array.from({ length: Math.max(0, endRow - startRow) }, (_, r) => {
          const row = startRow + r
          return (
            <div
              key={row}
              style={{ position: 'absolute', top: padding + row * rowHeight, left: padding, right: padding, height: cellHeight }}
            >
              {Array.from({ length: columns }, (_, c) => {
                const index = row * columns + c
                if (index >= count) return null
                return (
                  <div
                    key={index}
                    style={{ position: 'absolute', left: c * (cellWidth + gap), top: 0, width: cellWidth, height: cellHeight }}
                  >
                    {renderCell(index)}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}
