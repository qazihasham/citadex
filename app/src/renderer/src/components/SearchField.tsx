import type { ChangeEvent, InputHTMLAttributes, KeyboardEvent } from 'react'
import { Icon } from './Icon'

type SearchFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'placeholder'> & {
  label: string
  value: string
  onChange: (value: string) => void
  className?: string
}

export function SearchField({ label, value, onChange, className, onKeyDown, ...props }: SearchFieldProps) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onChange(event.target.value)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event)
    if (event.key === 'Escape' && value) {
      event.preventDefault()
      onChange('')
    }
  }

  return <label className={`flex min-h-11 w-full max-w-80 items-center gap-2 rounded-pill border border-line-strong bg-surface-1 px-4 text-ink-muted focus-within:border-accent focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${className ?? ''}`}>
    <Icon name="search" size={16} />
    <span className="sr-only">{label}</span>
    <input {...props} type="search" aria-label={label} placeholder={label} value={value} onChange={handleChange} onKeyDown={handleKeyDown} className="search-field-input min-h-10 min-w-0 flex-1 border-0 bg-transparent text-body text-ink outline-none placeholder:text-ink-subtle" />
    {value && <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="grid size-8 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none"><Icon name="close" size={16} /></button>}
  </label>
}
