import { useState } from 'react'
import { Icon } from './Icon'
import type { IconName } from './Icon'

export type TabItem = { value: string; label: string; icon?: IconName }
type TabsProps = {
  items: TabItem[]
  label: string
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
}

export function Tabs({ items, label, value, defaultValue, onChange }: TabsProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue ?? items[0]?.value ?? '')
  const selectedValue = value ?? uncontrolledValue
  const select = (nextValue: string) => {
    if (value === undefined) setUncontrolledValue(nextValue)
    onChange?.(nextValue)
  }

  return <nav aria-label={label} className="tabs-nav flex min-w-0 gap-1 overflow-x-auto">
    {items.map(item => <button
      key={item.value}
      type="button"
      aria-pressed={selectedValue === item.value}
      onClick={() => select(item.value)}
      className="inline-flex flex-none items-center gap-2 whitespace-nowrap rounded-pill bg-transparent px-4 text-label font-medium text-ink-muted transition-tabs duration-press ease-standard fine-hover:not-aria-pressed:bg-hover fine-hover:not-aria-pressed:text-ink focus-visible:focus-ring active:press-scale aria-pressed:bg-surface-3 aria-pressed:text-ink motion-reduce:transform-none motion-reduce:transition-none"
    >
      {item.icon && <Icon name={item.icon} size={16} />}
      {item.label}
    </button>)}
  </nav>
}
