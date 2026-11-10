import { Button } from './Button'
import { Menu } from './Menu'

export type SelectionBarAction = {
  label: string
  onClick: () => void
  variant?: 'tonal' | 'danger'
}

type SelectionBarProps = {
  count: number
  total?: number
  actions: SelectionBarAction[]
  onClear: () => void
  onSelectAll?: () => void
}

export function SelectionBar({ count, total, actions, onClear, onSelectAll }: SelectionBarProps) {
  if (count === 0) return null

  const canSelectAll = onSelectAll && total !== undefined && count < total

  return <div role="toolbar" aria-label="Selection" data-area="selection-bar" className="sticky top-0 z-sticky flex flex-wrap items-center gap-2 rounded-lg border border-line-strong bg-surface-1 px-3 py-2 selection-bar-motion" onKeyDown={event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      const list = event.currentTarget.nextElementSibling
      if (list instanceof HTMLElement) {
        if (!list.hasAttribute('tabindex') && !list.matches('a, button, input, select, textarea')) list.tabIndex = -1
        list.focus()
      }
      onClear()
    }
  }}>
    <span aria-live="polite" aria-atomic="true" className="text-label font-medium text-ink">{count} selected</span>
    {canSelectAll && <Button variant="ghost" size="sm" onClick={onSelectAll}>Select all {total}</Button>}
    {actions.slice(0, 3).map(action => <Button key={action.label} variant={action.variant ?? 'tonal'} size="sm" onClick={action.onClick}>{action.label}</Button>)}
    {actions.length > 3 && <Menu label="More selection actions" triggerIcon="more" triggerLabel="More selection actions" align="end" items={actions.slice(3).map(action => ({ label: action.label, danger: action.variant === 'danger', onSelect: action.onClick }))} />}
    <Button variant="ghost" size="sm" className="ml-auto" onClick={onClear}>Clear</Button>
  </div>
}
