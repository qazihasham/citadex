import { useRef, useState } from 'react'
import { Icon } from './Icon'
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group'
import { useDisabledReason } from './disabled-reason'
import type { Option } from './types'

type SegmentOption = Option & { badge?: string; disabled?: boolean; disabledReason?: string }
type SegmentedControlProps = {
  options: SegmentOption[]
  label: string
  labelHidden?: boolean
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
}

type SegmentProps = { option: SegmentOption; selected: boolean; arrowRef: { current: boolean }; onSelect: (value: string) => void }

function Segment({ option, selected, arrowRef, onSelect }: SegmentProps) {
  const reason = useDisabledReason({ reason: option.disabledReason, disabled: option.disabled, enrolled: 'disabledReason' in option })
  const disabled = option.disabled === true
  const segment = <ToggleGroupItem role="button" value={option.value} tabIndex={disabled ? 0 : undefined} aria-pressed={selected} aria-disabled={disabled || undefined} aria-describedby={reason.describedBy()} onKeyDown={event => { arrowRef.current = event.key === 'ArrowLeft' || event.key === 'ArrowRight' }} onFocus={() => { if (disabled) arrowRef.current = false; else if (arrowRef.current) { arrowRef.current = false; onSelect(option.value) } }} onClick={event => { if (disabled) event.preventDefault() }} className="min-h-control-md shrink-0 whitespace-nowrap border-r border-line-strong bg-transparent px-4 text-label text-ink-muted transition-colors transition-transform duration-press ease-citadex last-of-type:border-r-0 focus-visible:z-10 focus-visible:focus-ring aria-pressed:bg-surface-3 aria-pressed:text-ink aria-disabled:cursor-not-allowed aria-disabled:text-ink-subtle fine-hover:bg-hover aria-disabled:fine-hover:bg-transparent active:press-scale aria-disabled:active:transform-none motion-reduce:transition-none motion-reduce:transform-none">
    {selected && <Icon name="check" size={16} />}
    {option.label}{option.badge && <span className="text-badge">{option.badge}</span>}
  </ToggleGroupItem>
  return reason.wrap(segment)
}

export function SegmentedControl({ options, label, labelHidden = false, value, defaultValue, onChange }: SegmentedControlProps) {
  const initial = defaultValue ?? options.find(option => !option.disabled)?.value ?? ''
  const [uncontrolledValue, setUncontrolledValue] = useState(initial)
  const arrowNavigation = useRef(false)
  const selectedValue = value ?? uncontrolledValue
  const select = (nextValue: string) => {
    if (options.find(option => option.value === nextValue)?.disabled) return
    if (value === undefined) setUncontrolledValue(nextValue)
    onChange?.(nextValue)
  }

  return <div className="flex min-w-0 flex-col gap-2">
    {!labelHidden && <p className="m-0 field-label">{label}</p>}
    <ToggleGroup type="single" role="group" value={selectedValue} onValueChange={next => { if (next) select(next) }} aria-label={label} className="inline-flex w-fit max-w-full self-start overflow-hidden rounded-pill border border-line-strong">
      {options.map(option => <Segment key={option.value} option={option} selected={selectedValue === option.value} arrowRef={arrowNavigation} onSelect={select} />)}
    </ToggleGroup>
  </div>
}
