import { useId, useState, type ChangeEvent, type SelectHTMLAttributes } from 'react'
import { cn } from '../lib/utils'
import { Icon } from './Icon'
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
  options: Option[]
  onChange?: (event: ChangeEvent<HTMLSelectElement>) => void
}

export function Select({ label, hint, error, placeholder, options, id: suppliedId, className, value, defaultValue, onChange, ...props }: SelectProps) {
  const generatedId = useId()
  const id = suppliedId ?? generatedId
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const [uncontrolledValue, setUncontrolledValue] = useState(String(defaultValue ?? options[0]?.value ?? ''))
  const selectedValue = String(value ?? uncontrolledValue)
  const selectedLabel = options.find(option => option.value === selectedValue)?.label
  const describedBy = [props['aria-describedby'], hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined

  const handleValueChange = (nextValue: string) => {
    if (value === undefined) setUncontrolledValue(nextValue)
    onChange?.({ target: { value: nextValue } } as ChangeEvent<HTMLSelectElement>)
  }

  return <div className="flex min-w-0 flex-col gap-2">
    <label className="text-body font-medium text-ink" htmlFor={id}>{label}</label>
    <SelectPrimitive value={selectedValue} onValueChange={handleValueChange} name={props.name} required={props.required} disabled={props.disabled}>
      <SelectTrigger id={id} className={cn('min-h-13 w-full max-w-full rounded-md border-line-strong bg-bg-well px-4 text-body text-ink shadow-none transition-colors focus-visible:border-accent focus-visible:focus-ring aria-expanded:border-accent disabled:bg-surface-3 disabled:text-ink-muted', className)} aria-invalid={error ? true : undefined} aria-describedby={describedBy}>
        <span className="block min-w-0 flex-1 overflow-hidden"><SelectValue className={!selectedLabel && placeholder ? 'text-ink-subtle' : undefined} placeholder={placeholder}>{selectedLabel ? <span className="block min-w-0 truncate">{selectedLabel}</span> : undefined}</SelectValue></span>
      </SelectTrigger>
      <SelectContent className="z-menu max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) rounded-lg border-line-strong bg-surface-3 p-2 text-ink shadow-pop" position="popper" align="start">
        {options.map(option => <SelectItem key={option.value} value={option.value} disabled={option.disabled} className="min-h-10 rounded-sm px-3 pr-10 text-body text-ink outline-none focus:bg-hover focus:text-ink aria-disabled:pointer-events-none aria-disabled:text-ink-subtle aria-disabled:opacity-100">
          <span className="min-w-0 truncate">{option.label}</span>
        </SelectItem>)}
      </SelectContent>
    </SelectPrimitive>
    {hint && <p id={hintId} className="m-0 text-meta text-ink-subtle">{hint}</p>}
    {error && <p id={errorId} className="m-0 flex items-center gap-2 text-meta text-danger"><Icon name="x-circle" size={16} label="Error" />{error}</p>}
  </div>
}
