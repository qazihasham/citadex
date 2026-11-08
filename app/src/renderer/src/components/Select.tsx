import { useId, type SelectHTMLAttributes } from 'react'
import { Icon } from './Icon'
import type { Option } from './types'

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & {
  label: string
  hint?: string
  error?: string
  options: Option[]
}

export function Select({ label, hint, error, options, id: suppliedId, className, ...props }: SelectProps) {
  const generatedId = useId()
  const id = suppliedId ?? generatedId
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [props['aria-describedby'], hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined

  return <div className={['cx-field', error && 'is-error'].filter(Boolean).join(' ')}>
    <label className="cx-label" htmlFor={id}>{label}</label>
    <div className="cx-select">
      <select {...props} id={id} className={className} aria-invalid={error ? true : undefined} aria-describedby={describedBy}>
        {options.map(option => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
      </select>
      <Icon name="chevron-down" size={16} />
    </div>
    {hint && <p className="cx-hint" id={hintId}>{hint}</p>}
    {error && <p className="cx-error" id={errorId}><Icon name="x-circle" size={16} label="Error" />{error}</p>}
  </div>
}
