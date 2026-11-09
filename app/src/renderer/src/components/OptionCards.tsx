import { useRef, useState, type KeyboardEvent } from 'react'
import { Badge } from './Badge'
import { Icon, type IconName } from './Icon'

export type OptionCardOption = { value: string; title: string; description?: string; badge?: string; icon?: IconName }
type OptionCardsProps = {
  label: string
  options: OptionCardOption[]
  value?: string
  onChange?: (value: string) => void
  defaultValue?: string
  minWidth?: number
  variant?: 'compact'
}

export function OptionCards({ label, options, value, onChange, defaultValue, minWidth, variant }: OptionCardsProps) {
  const [internalValue, setInternalValue] = useState(defaultValue ?? options[0]?.value)
  const selectedValue = value ?? internalValue
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const compact = variant === 'compact'

  const select = (nextValue: string) => {
    if (value === undefined) setInternalValue(nextValue)
    onChange?.(nextValue)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!delta || !options.length) return
    event.preventDefault()
    const nextIndex = (index + delta + options.length) % options.length
    const nextValue = options[nextIndex].value
    select(nextValue)
    buttons.current.get(nextValue)?.focus()
  }

  return <div role="radiogroup" aria-label={label} className={`grid w-full gap-3 ${compact ? 'grid-cols-1 gap-2 md:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'}`} style={minWidth ? { gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${minWidth}px), 1fr))` } : undefined}>
    {options.map((option, index) => {
      const selected = selectedValue === option.value
      return <button key={option.value} ref={element => { if (element) buttons.current.set(option.value, element); else buttons.current.delete(option.value) }} type="button" role="radio" aria-checked={selected} tabIndex={selected || (!selectedValue && index === 0) ? 0 : -1} onClick={() => select(option.value)} onKeyDown={event => handleKeyDown(event, index)} className={`relative flex min-w-0 flex-col gap-1 rounded-xl border p-4 text-left text-ink transition duration-press ease-citadex active:press-scale motion-reduce:active:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${selected ? 'border-selected-line bg-selected' : compact ? 'border-line-strong bg-surface-2 hover:border-line-focus hover:bg-surface-3' : 'border-line-strong bg-transparent hover:border-line-focus hover:bg-hover'} ${compact ? 'min-h-18 flex-row items-center gap-3 rounded-lg px-4 py-3' : ''}`}>
        {compact && option.icon && <Icon name={option.icon} size={20} className="text-ink-muted" />}
        <span className={`flex min-w-0 items-center gap-2 pr-8 text-label font-semibold ${compact ? 'flex-1 pr-0 font-normal' : ''}`}>{option.title}{option.badge && <Badge tone="new">{option.badge}</Badge>}</span>
        {!compact && option.description && <span className={`text-body text-ink-muted ${selected ? 'text-ink-on-selected' : ''}`}>{option.description}</span>}
        <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full ${compact ? 'static' : 'absolute right-4 top-4'} ${selected ? 'bg-accent text-on-saturated' : compact ? 'bg-transparent text-ink' : 'bg-surface-3 text-accent-ink'}`}><Icon name="check" size={compact ? 18 : 16} className={selected ? '' : 'invisible'} /></span>
      </button>
    })}
  </div>
}
