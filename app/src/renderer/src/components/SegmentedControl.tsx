import { useId, useRef, useState } from 'react'
import { Icon } from './Icon'
import { Tooltip } from './Tooltip'
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group'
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

export function SegmentedControl({ options, label, labelHidden = false, value, defaultValue, onChange }: SegmentedControlProps) {
  const initial = defaultValue ?? options.find(option => !option.disabled)?.value ?? ''
  const [uncontrolledValue, setUncontrolledValue] = useState(initial)
  const [openTooltip, setOpenTooltip] = useState<string>()
  const arrowNavigation = useRef(false)
  const selectedValue = value ?? uncontrolledValue
  const generatedId = useId()
  const select = (nextValue: string) => {
    if (options.find(option => option.value === nextValue)?.disabled) return
    if (value === undefined) setUncontrolledValue(nextValue)
    onChange?.(nextValue)
  }

  return <div className="flex min-w-0 flex-col gap-2">
    {!labelHidden && <p className="m-0 field-label">{label}</p>}
    <ToggleGroup type="single" role="group" value={selectedValue} onValueChange={next => { if (next) select(next) }} aria-label={label} className="inline-flex w-fit max-w-full self-start overflow-hidden rounded-pill border border-line-strong">
    {options.map((option, index) => {
      const disabled = option.disabled === true
      const reasonId = `${generatedId}-${index}-reason`
      const segment = <ToggleGroupItem role="button" value={option.value} tabIndex={disabled ? 0 : undefined} aria-pressed={selectedValue === option.value} aria-disabled={disabled || undefined} aria-describedby={disabled && option.disabledReason ? reasonId : undefined} onKeyDown={event => { arrowNavigation.current = event.key === 'ArrowLeft' || event.key === 'ArrowRight' }} onFocus={() => { if (disabled) { arrowNavigation.current = false; setOpenTooltip(option.value) } else if (arrowNavigation.current) { arrowNavigation.current = false; select(option.value) } }} onBlur={() => { if (disabled) setOpenTooltip(undefined) }} onClick={event => { if (disabled) event.preventDefault() }} className="min-h-10 flex-1 border-r border-line-strong bg-transparent px-4 text-label text-ink-muted transition-colors transition-transform duration-press ease-citadex last:border-r-0 focus-visible:z-10 focus-visible:focus-ring aria-pressed:bg-surface-3 aria-pressed:text-ink aria-disabled:cursor-not-allowed aria-disabled:text-ink-subtle hover:bg-hover aria-disabled:hover:bg-transparent active:press-scale aria-disabled:active:transform-none motion-reduce:transition-none motion-reduce:transform-none">
        {selectedValue === option.value && <Icon name="check" size={16} />}
        {option.label}{option.badge && <span className="text-badge">{option.badge}</span>}
      </ToggleGroupItem>
      return <span key={option.value} className="inline-flex min-w-0">
        {disabled && option.disabledReason ? <Tooltip label={option.disabledReason} delay={0} open={openTooltip === option.value} onOpenChange={open => setOpenTooltip(open ? option.value : undefined)}>{segment}</Tooltip> : segment}
        {disabled && option.disabledReason && <span className="sr-only" id={reasonId}>{option.disabledReason}</span>}
      </span>
    })}
    </ToggleGroup>
  </div>
}
