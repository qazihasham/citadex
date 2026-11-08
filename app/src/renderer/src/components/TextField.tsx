import { useEffect, useId, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent, type TextareaHTMLAttributes } from 'react'
import { Icon } from './Icon'

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'onChange'> & {
  label: string
  hint?: string
  error?: string
  multiline?: boolean
  kbd?: string
  onAcceptSuggestion?: (suggestion: string) => void
  recommendedLength?: number
  onChange?: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void
}

export function TextField({ label, hint, error, multiline = false, kbd, onAcceptSuggestion, recommendedLength, id: suppliedId, className, value, defaultValue, onChange, onKeyDown, placeholder, ...props }: TextFieldProps) {
  const generatedId = useId()
  const id = suppliedId ?? generatedId
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const countId = `${id}-count`
  const [uncontrolledValue, setUncontrolledValue] = useState(String(defaultValue ?? ''))
  const currentValue = String(value ?? uncontrolledValue)
  const count = currentValue.length
  const over = recommendedLength !== undefined && count > recommendedLength
  const [announcement, setAnnouncement] = useState('')
  const previousOver = useRef(over)

  useEffect(() => {
    if (recommendedLength === undefined) return
    if (previousOver.current !== over) setAnnouncement(over ? 'Longer than recommended' : 'Within recommended length')
    previousOver.current = over
  }, [over, recommendedLength])

  const describedBy = [props['aria-describedby'], hint && hintId, error && errorId, recommendedLength !== undefined && countId].filter(Boolean).join(' ') || undefined
  const handleChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (value === undefined) setUncontrolledValue(event.currentTarget.value)
    onChange?.(event)
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (kbd && onAcceptSuggestion && event.key === 'Tab' && !event.shiftKey && !event.currentTarget.value) {
      event.preventDefault()
      onAcceptSuggestion(placeholder ?? '')
    }
    onKeyDown?.(event as KeyboardEvent<HTMLInputElement>)
  }

  const control = multiline
    ? <textarea {...(props as unknown as TextareaHTMLAttributes<HTMLTextAreaElement>)} id={id} className={['cx-input', 'cx-input--multi', className].filter(Boolean).join(' ')} placeholder={placeholder} value={value} defaultValue={value === undefined ? defaultValue : undefined} aria-invalid={error ? true : undefined} aria-describedby={describedBy} onChange={handleChange} onKeyDown={handleKeyDown} />
    : <input {...props} id={id} className={['cx-input', className].filter(Boolean).join(' ')} placeholder={placeholder} value={value} defaultValue={value === undefined ? defaultValue : undefined} aria-invalid={error ? true : undefined} aria-describedby={describedBy} onChange={handleChange} onKeyDown={handleKeyDown} />

  return <div className={['cx-field', error && 'is-error'].filter(Boolean).join(' ')}>
    <label className="cx-label" htmlFor={id}>{label}</label>
    {kbd ? <div className="cx-input-wrap">{control}<kbd className="cx-input-kbd">{kbd}</kbd></div> : control}
    {(hint || recommendedLength !== undefined) && <div className="cx-field__meta">
      {hint && <p className="cx-hint" id={hintId}>{hint}</p>}
      {recommendedLength !== undefined && <span className={['cx-count', over && 'is-over'].filter(Boolean).join(' ')} id={countId}>
        {over && <Icon name="alert-triangle" size={16} />}
        <span>{count} / {recommendedLength}</span>
        {over && <span> · Longer than recommended</span>}
      </span>}
    </div>}
    {recommendedLength !== undefined && <span className="cx-sr" role="status">{announcement}</span>}
    {error && <p className="cx-error" id={errorId}><Icon name="x-circle" size={16} label="Error" />{error}</p>}
  </div>
}
