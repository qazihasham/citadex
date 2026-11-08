import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Icon } from './Icon'
import { Tooltip } from './Tooltip'
import type { Option } from './types'

type SegmentOption = Option & { badge?: string; disabled?: boolean; disabledReason?: string }
type SegmentedControlProps = {
  options: SegmentOption[]
  label: string
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
}

export function SegmentedControl({ options, label, value, defaultValue, onChange }: SegmentedControlProps) {
  const initial = defaultValue ?? options.find(option => !option.disabled)?.value ?? ''
  const [uncontrolledValue, setUncontrolledValue] = useState(initial)
  const selectedValue = value ?? uncontrolledValue
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([])
  const generatedId = useId()
  const select = (nextValue: string) => {
    if (value === undefined) setUncontrolledValue(nextValue)
    onChange?.(nextValue)
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!direction || !options.length) return
    event.preventDefault()
    const nextIndex = (index + direction + options.length) % options.length
    buttonRefs.current[nextIndex]?.focus()
    const nextOption = options[nextIndex]
    if (!nextOption.disabled) select(nextOption.value)
  }

  return <div className="cx-seg" role="group" aria-label={label}>
    {options.map((option, index) => {
      const disabled = option.disabled === true
      const reasonId = `${generatedId}-${index}-reason`
      const button = <button ref={element => { buttonRefs.current[index] = element }} type="button"
        aria-pressed={selectedValue === option.value} aria-disabled={disabled || undefined}
        aria-describedby={disabled ? reasonId : undefined}
        onClick={() => { if (!disabled) select(option.value) }}
        onKeyDown={event => handleKeyDown(event, index)}>
        <Icon name="check" size={16} className="cx-seg__ck" />{option.label}
        {option.badge && <span className="cx-text-badge">{option.badge}</span>}
      </button>
      return <span className="cx-seg__item" key={option.value}>
        {disabled && option.disabledReason ? <Tooltip label={option.disabledReason}>{button}</Tooltip> : <span className="cx-tip-anchor">{button}</span>}
        {disabled && option.disabledReason && <span className="cx-sr" id={reasonId}>{option.disabledReason}</span>}
      </span>
    })}
  </div>
}
