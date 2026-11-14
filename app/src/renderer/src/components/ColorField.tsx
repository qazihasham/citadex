import { useId, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent } from 'react'
import { Icon } from './Icon'
import { Input } from './ui/input'

type ColorFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'type'> & {
  label: string
  value: string
  onChange: (hex: string) => void
  hint?: string
  error?: string
}

const invalidColorMessage = 'Enter a colour like #1F2430'

function normalizeHex(value: string): string | undefined {
  const hex = value.trim().replace(/^#/, '')
  if (/^[\da-f]{3}$/i.test(hex)) return `#${hex.split('').map(character => character + character).join('').toUpperCase()}`
  if (/^[\da-f]{6}$/i.test(hex)) return `#${hex.toUpperCase()}`
  return undefined
}

export function ColorField({ label, value, onChange, hint, error, id: suppliedId, disabled = false, ...props }: ColorFieldProps) {
  const generatedId = useId()
  const id = suppliedId ?? generatedId
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const colorInputRef = useRef<HTMLInputElement>(null)
  const [draftState, setDraftState] = useState<{ baseValue: string; value: string } | null>(null)
  const [invalidForValue, setInvalidForValue] = useState<string | null>(null)
  const draft = draftState?.baseValue === value ? draftState.value : value
  const displayedError = error ?? (invalidForValue === value ? invalidColorMessage : undefined)

  const commit = () => {
    const normalized = normalizeHex(draft)
    if (!normalized) {
      setInvalidForValue(value)
      return
    }
    setInvalidForValue(null)
    setDraftState({ baseValue: value, value: normalized })
    onChange(normalized)
  }

  const handleTextChange = (event: ChangeEvent<HTMLInputElement>) => {
    setDraftState({ baseValue: value, value: event.currentTarget.value })
    setInvalidForValue(null)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      commit()
    }
    props.onKeyDown?.(event)
  }

  const handleColorChange = (event: ChangeEvent<HTMLInputElement>) => {
    const normalized = normalizeHex(event.currentTarget.value)
    if (!normalized) return
    setDraftState({ baseValue: value, value: normalized })
    setInvalidForValue(null)
    onChange(normalized)
  }

  const describedBy = [props['aria-describedby'], hint && hintId, displayedError && errorId].filter(Boolean).join(' ') || undefined
  const controlClasses = 'field-control flex min-w-0 items-center gap-2 border border-line-strong bg-bg-well text-ink focus-within:border-accent aria-invalid:border-danger focus-within:aria-invalid:border-danger data-[disabled]:bg-surface-3 data-[disabled]:text-ink-muted'

  return <div className="flex min-w-0 flex-col gap-field-label-gap">
    <label className="field-label text-ink" htmlFor={id}>{label}</label>
    <div className={controlClasses} aria-invalid={displayedError ? true : undefined} data-disabled={disabled ? '' : undefined}>
      <button type="button" aria-label={`Choose ${label} colour`} disabled={disabled} onClick={() => colorInputRef.current?.click()} className="color-field-swatch size-5 shrink-0 rounded-sm border border-line-strong focus-visible:focus-ring disabled:cursor-not-allowed" style={{ backgroundColor: value }} />
      <Input {...props} id={id} type="text" value={draft} disabled={disabled} className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 field text-ink shadow-none outline-none focus-visible:border-transparent aria-invalid:border-transparent disabled:opacity-100" aria-invalid={displayedError ? true : undefined} aria-describedby={describedBy} onChange={handleTextChange} onBlur={commit} onKeyDown={handleKeyDown} />
      <input ref={colorInputRef} type="color" value={normalizeHex(value) ?? '#000000'} tabIndex={-1} aria-hidden="true" disabled={disabled} onChange={handleColorChange} className="sr-only" />
    </div>
    {hint && <p className="m-0 text-meta text-ink-subtle" id={hintId}>{hint}</p>}
    {displayedError && <p className="m-0 flex items-center gap-2 text-meta text-danger" id={errorId}><Icon name="x-circle" size={16} label="Error" />{displayedError}</p>}
  </div>
}
