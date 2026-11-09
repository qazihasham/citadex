import { useCallback, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { GroupImperativeHandle } from 'react-resizable-panels'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from './ui/resizable'

type ResizableSplitProps = {
  top: ReactNode
  bottom: ReactNode
  defaultSize?: number
  minSize?: number
  storageKey: string
}

function usePanelStacked() {
  const [media] = useState(() => {
    const breakpoint = getComputedStyle(document.documentElement).getPropertyValue('--breakpoint-panel-stack').trim()
    return breakpoint && typeof window.matchMedia === 'function' ? window.matchMedia(`(width < ${breakpoint})`) : undefined
  })
  const subscribe = useCallback((onChange: () => void) => {
    media?.addEventListener('change', onChange)
    return () => media?.removeEventListener('change', onChange)
  }, [media])
  return useSyncExternalStore(subscribe, () => media?.matches ?? true)
}

function readLayout(storageKey: string): Record<string, number> | undefined {
  try {
    const stored = localStorage.getItem(storageKey)
    if (!stored) return undefined
    const layout: unknown = JSON.parse(stored)
    if (typeof layout === 'object' && layout !== null && 'top' in layout && 'bottom' in layout && typeof layout.top === 'number' && typeof layout.bottom === 'number') return { top: layout.top, bottom: layout.bottom }
  } catch { /* Storage can be unavailable in private contexts. */ }
  return undefined
}

export function ResizableSplit({ top, bottom, defaultSize = 55, minSize = 20, storageKey }: ResizableSplitProps) {
  const stacked = usePanelStacked()
  const safeMinSize = Math.min(50, Math.max(0, minSize))
  const safeDefaultSize = Math.min(100 - safeMinSize, Math.max(safeMinSize, defaultSize))
  const initialLayout = useMemo(() => readLayout(storageKey) ?? { top: safeDefaultSize, bottom: 100 - safeDefaultSize }, [storageKey, safeDefaultSize])
  const groupRef = useRef<GroupImperativeHandle>(null)
  const [layout, setLayout] = useState(initialLayout)
  const saveLayout = useCallback((layout: Record<string, number>) => {
    setLayout(layout)
    try { localStorage.setItem(storageKey, JSON.stringify(layout)) } catch { /* Storage can be unavailable in private contexts. */ }
  }, [storageKey])

  if (stacked) return <div className="flex flex-col gap-4">{top}{bottom}</div>

  return <div className="flex min-h-0 flex-1 flex-col">
    <ResizablePanelGroup groupRef={groupRef} orientation="vertical" defaultLayout={layout} onLayoutChange={saveLayout} className="min-h-0 flex-1">
      <ResizablePanel id="top" defaultSize={`${safeDefaultSize}%`} minSize={`${safeMinSize}%`} className="min-h-0 overflow-y-auto">{top}</ResizablePanel>
      <ResizableHandle aria-label="Resize Sources and Chats" onKeyDownCapture={event => {
        if (event.key === 'Enter') {
          event.preventDefault()
          event.stopPropagation()
          groupRef.current?.setLayout({ top: safeDefaultSize, bottom: 100 - safeDefaultSize })
        }
      }} className="group relative h-3 touch-none cursor-row-resize select-none after:absolute after:inset-x-0 after:h-px after:bg-line hover:after:bg-ink-muted focus-visible:outline-none focus-visible:after:bg-accent">
        <span aria-hidden="true" className="relative z-10 h-1 w-8 rounded-pill bg-line-strong group-hover:bg-ink-muted group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-accent" />
      </ResizableHandle>
      <ResizablePanel id="bottom" defaultSize={`${100 - safeDefaultSize}%`} minSize={`${safeMinSize}%`} className="min-h-0 overflow-y-auto">{bottom}</ResizablePanel>
    </ResizablePanelGroup>
  </div>
}
