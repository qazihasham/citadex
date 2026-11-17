import { useCallback, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import type { GroupImperativeHandle, LayoutChangedMeta, PanelImperativeHandle } from 'react-resizable-panels'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from './ui/resizable'

type ResizableSplitProps = {
  orientation?: 'vertical'
  top: ReactNode
  bottom: ReactNode
  defaultSize?: number
  minSize?: number
  storageKey: string
}

type HorizontalSplitProps = {
  orientation: 'horizontal'
  left: ReactNode
  right: ReactNode
  children: ReactNode
  leftCollapsed?: boolean
  rightCollapsed?: boolean
  storageKey: string
}

export function ResizableSplit(props: ResizableSplitProps | HorizontalSplitProps) {
  return props.orientation === 'horizontal' ? <HorizontalSplit {...props} /> : <VerticalSplit {...props} />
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

function VerticalSplit({ top, bottom, defaultSize = 55, minSize = 20, storageKey }: ResizableSplitProps) {
  const stacked = usePanelStacked()
  const safeMinSize = Math.min(50, Math.max(0, minSize))
  const safeDefaultSize = Math.min(100 - safeMinSize, Math.max(safeMinSize, defaultSize))
  const initialLayout = useMemo(() => readLayout(storageKey) ?? { top: safeDefaultSize, bottom: 100 - safeDefaultSize }, [storageKey, safeDefaultSize])
  const groupRef = useRef<GroupImperativeHandle>(null)
  const saveLayout = useCallback((layout: Record<string, number>) => {
    try { localStorage.setItem(storageKey, JSON.stringify(layout)) } catch { /* Storage can be unavailable in private contexts. */ }
  }, [storageKey])

  if (stacked) return <div className="flex flex-col gap-4">{top}{bottom}</div>

  return <div className="flex min-h-0 flex-1 flex-col">
    <ResizablePanelGroup groupRef={groupRef} orientation="vertical" defaultLayout={initialLayout} onLayoutChanged={saveLayout} className="min-h-0 flex-1" style={{ overflow: 'visible' }}>
      <ResizablePanel id="top" defaultSize={`${safeDefaultSize}%`} minSize={`${safeMinSize}%`} className="h-full min-h-0" style={{ overflow: 'visible' }}>{top}</ResizablePanel>
      <ResizableHandle aria-label="Resize Sources and Chats" onKeyDownCapture={event => {
        if (event.key === 'Enter') {
          event.preventDefault()
          event.stopPropagation()
          groupRef.current?.setLayout({ top: safeDefaultSize, bottom: 100 - safeDefaultSize })
        }
      }} className="group relative h-3 touch-none cursor-row-resize select-none after:absolute after:inset-x-0 after:h-px after:bg-line fine-hover:after:bg-ink-muted focus-visible:outline-none focus-visible:after:bg-accent">
        <span aria-hidden="true" className="relative z-10 h-1 w-8 rounded-pill bg-line-strong group-hover:bg-ink-muted group-focus-visible:focus-ring" />
      </ResizableHandle>
      <ResizablePanel id="bottom" defaultSize={`${100 - safeDefaultSize}%`} minSize={`${safeMinSize}%`} className="h-full min-h-0" style={{ overflow: 'visible' }}>{bottom}</ResizablePanel>
    </ResizablePanelGroup>
  </div>
}

function HorizontalSplit({ left, right, children, leftCollapsed = false, rightCollapsed = false, storageKey }: HorizontalSplitProps) {
  const stacked = usePanelStacked()
  if (stacked) return <div className="flex min-w-0 flex-col gap-4">{children}{left}{right}</div>
  return <HorizontalPanels left={left} right={right} leftCollapsed={leftCollapsed} rightCollapsed={rightCollapsed} storageKey={storageKey} orientation="horizontal">{children}</HorizontalPanels>
}

function HorizontalPanels({ left, right, children, leftCollapsed = false, rightCollapsed = false, storageKey }: HorizontalSplitProps) {
  const [tokens] = useState(() => {
    const styles = getComputedStyle(document.documentElement)
    const read = (name: string) => parseFloat(styles.getPropertyValue(name))
    return { min: read('--panel-min'), max: read('--panel-max'), default: read('--panel-w'), rail: read('--panel-rail'), step: read('--space-4'), conversationMin: styles.getPropertyValue('--conversation-min').trim() }
  })
  const clamp = (width: number) => Math.min(tokens.max, Math.max(tokens.min, width))
  const readWidth = (side: 'left' | 'right') => {
    try {
      const stored = localStorage.getItem(`${storageKey}.${side}`)
      if (stored !== null && Number.isFinite(Number(stored))) return clamp(Number(stored))
    } catch { /* Storage may be unavailable. */ }
    return tokens.default
  }
  const [leftWidth, setLeftWidth] = useState(() => readWidth('left'))
  const [rightWidth, setRightWidth] = useState(() => readWidth('right'))
  const leftRef = useRef<PanelImperativeHandle>(null)
  const rightRef = useRef<PanelImperativeHandle>(null)
  const groupElement = useRef<HTMLDivElement>(null)
  const explicitResize = useRef(false)
  const saveLayout = (layout: Record<string, number>, meta: LayoutChangedMeta) => {
    if (!meta.isUserInteraction && !explicitResize.current) return
    explicitResize.current = false
    const group = groupElement.current
    if (!group) return
    // Completed layouts are percentages of the space left after the handles.
    const handlesWidth = Array.from(group.children).reduce((width, child) => width + (child instanceof HTMLElement && child.hasAttribute('data-separator') ? child.offsetWidth : 0), 0)
    const availableWidth = group.offsetWidth - handlesWidth
    const saveWidth = (side: 'left' | 'right', share: number, previousWidth: number) => {
      const width = clamp(Math.round(share * availableWidth / 100))
      if (width === previousWidth) return
      if (side === 'left') setLeftWidth(width)
      else setRightWidth(width)
      try { localStorage.setItem(`${storageKey}.${side}`, String(width)) } catch { /* Storage may be unavailable. */ }
    }
    if (!leftCollapsed) saveWidth('left', layout.sources, leftWidth)
    if (!rightCollapsed) saveWidth('right', layout.studio, rightWidth)
  }
  const resetWidth = (side: 'left' | 'right') => {
    const panel = (side === 'left' ? leftRef : rightRef).current
    explicitResize.current = true
    panel?.resize(tokens.default)
    explicitResize.current = false
  }
  const handleClass = 'panel-width-handle group h-full w-4 touch-none cursor-col-resize select-none focus-visible:outline-none'
  const resizeWithKeyboard = (side: 'left' | 'right', event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      resetWidth(side)
      return
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    event.stopPropagation()
    const panel = (side === 'left' ? leftRef : rightRef).current
    if (!panel) return
    const direction = (event.key === 'ArrowRight' ? 1 : -1) * (side === 'left' ? 1 : -1)
    explicitResize.current = true
    panel.resize(clamp(panel.getSize().inPixels + direction * tokens.step))
    explicitResize.current = false
  }

  return <ResizablePanelGroup elementRef={groupElement} orientation="horizontal" onLayoutChanged={saveLayout} className="min-h-0 flex-1 flex-row">
    <ResizablePanel id="sources" panelRef={leftRef} defaultSize={leftCollapsed ? tokens.rail : leftWidth} minSize={leftCollapsed ? tokens.rail : tokens.min} maxSize={leftCollapsed ? tokens.rail : tokens.max} groupResizeBehavior="preserve-pixel-size" className="h-full">{left}</ResizablePanel>
    <ResizableHandle aria-label="Resize Sources panel" aria-hidden={leftCollapsed || undefined} disabled={leftCollapsed} aria-valuetext={`${Math.round(leftWidth)} pixels`} disableDoubleClick onDoubleClick={() => resetWidth('left')} onKeyDownCapture={event => resizeWithKeyboard('left', event)} className={handleClass}><span aria-hidden="true" className={`h-8 w-1 rounded-pill bg-line-strong group-focus-visible:focus-ring ${leftCollapsed ? 'invisible' : ''}`} /></ResizableHandle>
    <ResizablePanel id="conversation" minSize={tokens.conversationMin} className="h-full">{children}</ResizablePanel>
    <ResizableHandle aria-label="Resize Studio panel" aria-hidden={rightCollapsed || undefined} disabled={rightCollapsed} aria-valuetext={`${Math.round(rightWidth)} pixels`} disableDoubleClick onDoubleClick={() => resetWidth('right')} onKeyDownCapture={event => resizeWithKeyboard('right', event)} className={handleClass}><span aria-hidden="true" className={`h-8 w-1 rounded-pill bg-line-strong group-focus-visible:focus-ring ${rightCollapsed ? 'invisible' : ''}`} /></ResizableHandle>
    <ResizablePanel id="studio" panelRef={rightRef} defaultSize={rightCollapsed ? tokens.rail : rightWidth} minSize={rightCollapsed ? tokens.rail : tokens.min} maxSize={rightCollapsed ? tokens.rail : tokens.max} groupResizeBehavior="preserve-pixel-size" className="h-full">{right}</ResizablePanel>
  </ResizablePanelGroup>
}
