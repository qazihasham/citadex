import { useId, useState, type ChangeEvent, type SelectHTMLAttributes } from 'react'
import { cn } from '../lib/utils'
import { Icon } from './Icon'
import { blocksKey, useDisabledReason } from './disabled-reason'
import {
  Select as SelectPrimitive,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select'
import type { Option } from './types'

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size' | 'onChange'> & {
  label: string
  placeholder?: string
  hint?: string
  error?: string
  disabledReason?: string
  options: Option[]
  onChange?: (event: ChangeEvent<HTMLSelectElement>) => void
}

export function Select(allProps: SelectProps) {
  const { label, hint, error, disabledReason, placeholder, options, id: suppliedId, className, value, defaultValue, onChange, ...props } = allProps
  const reason = useDisabledReason({ reason: disabledReason, disabled: props.disabled, enrolled: 'disabledReason' in allProps })
  const [open, setOpen] = useState(false)
  const generatedId = useId()
  const id = suppliedId ?? generatedId
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const [uncontrolledValue, setUncontrolledValue] = useState(String(defaultValue ?? options[0]?.value ?? ''))
  const selectedValue = String(value ?? uncontrolledValue)
  const selectedLabel = options.find(option => option.value === selectedValue)?.label
  const describedBy = reason.describedBy([props['aria-describedby'], hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined)

  const handleValueChange = (nextValue: string) => {
    if (reason.active) return
    if (value === undefined) setUncontrolledValue(nextValue)
    const target = { value: nextValue }
    onChange?.({ target, currentTarget: target } as ChangeEvent<HTMLSelectElement>)
  }

  return <div className="flex min-w-0 flex-col gap-field-label-gap">
    <label className="field-label text-ink" htmlFor={id}>{label}</label>
    <SelectPrimitive value={selectedValue} onValueChange={handleValueChange} open={open && !reason.active} onOpenChange={next => { if (!reason.active) setOpen(next) }} name={props.name} required={props.required} disabled={props.disabled && !reason.active}>
      {reason.wrap(<SelectTrigger id={id} className={cn('field-control w-full max-w-full border-line-strong bg-bg-well text-ink shadow-none transition-colors focus-visible:border-accent aria-expanded:border-accent aria-invalid:border-danger focus-visible:aria-invalid:border-danger disabled:bg-surface-3 disabled:text-ink-muted aria-disabled:cursor-not-allowed aria-disabled:bg-surface-3 aria-disabled:text-ink-muted', className)} aria-invalid={error ? true : undefined} aria-describedby={describedBy} aria-disabled={reason.active || undefined} onClick={reason.guard()} onPointerDown={reason.guard()} onKeyDown={event => { if (reason.active && blocksKey(event)) event.preventDefault() }}>
        <span className="block min-w-0 flex-1 overflow-hidden"><SelectValue className={!selectedLabel && placeholder ? 'text-ink-subtle' : undefined} placeholder={placeholder}>{selectedLabel ? <span className="block min-w-0 truncate">{selectedLabel}</span> : undefined}</SelectValue></span>
      </SelectTrigger>)}
      <SelectContent className="menu-surface max-h-(--radix-select-content-available-height)" position="popper" align="start">
        {options.map(option => <SelectItem key={option.value} value={option.value} disabled={option.disabled} className="menu-row relative aria-disabled:pointer-events-none aria-disabled:text-ink-subtle aria-disabled:opacity-100">
          <span className="min-w-0 truncate">{option.label}</span>
        </SelectItem>)}
      </SelectContent>
    </SelectPrimitive>
    {hint && <p id={hintId} className="m-0 text-meta text-ink-subtle">{hint}</p>}
    {error && <p id={errorId} className="m-0 flex items-center gap-2 text-meta text-danger"><Icon name="x-circle" size={16} label="Error" />{error}</p>}
  </div>
}
