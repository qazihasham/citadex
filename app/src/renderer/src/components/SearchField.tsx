import { forwardRef, type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent } from 'react'
import { Icon } from './Icon'

type SearchFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'placeholder'> & {
  label: string
  value: string
  onChange: (value: string) => void
  className?: string
}

export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField({ label, value, onChange, className, onKeyDown, ...props }, ref) {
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

  return <label className={`flex min-h-11 w-full max-w-80 items-center gap-2 rounded-pill border border-line-strong bg-surface-1 px-4 text-ink-muted focus-within:border-accent ${className ?? ''}`}>
    <Icon name="search" size={16} />
    <span className="sr-only">{label}</span>
    <input {...props} ref={ref} type="search" aria-label={label} placeholder={label} value={value} onChange={handleChange} onKeyDown={handleKeyDown} className="search-field-input min-h-10 min-w-0 flex-1 border-0 bg-transparent text-body text-ink outline-none placeholder:text-ink-subtle" />
    {value && <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="grid size-8 shrink-0 place-items-center rounded-pill text-ink-muted fine-hover:bg-hover fine-hover:text-ink focus-visible:focus-ring motion-reduce:transition-none"><Icon name="close" size={16} /></button>}
  </label>
})
