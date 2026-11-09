import { useEffect, useId, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent, type TextareaHTMLAttributes } from 'react'
import { Icon } from './Icon'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'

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

  const controlClasses = ['w-full min-h-13 rounded-md border border-line-strong bg-bg-well px-4 text-body text-ink shadow-none outline-none transition-colors placeholder:text-ink-subtle focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg aria-invalid:border-danger motion-reduce:transition-none', className].filter(Boolean).join(' ')
  const control = multiline
    ? <Textarea {...(props as unknown as TextareaHTMLAttributes<HTMLTextAreaElement>)} id={id} className={`${controlClasses} min-h-30 resize-y py-3 leading-relaxed`} placeholder={placeholder} value={value} defaultValue={value === undefined ? defaultValue : undefined} aria-invalid={error ? true : undefined} aria-describedby={describedBy} onChange={handleChange} onKeyDown={handleKeyDown} />
    : <Input {...props} id={id} className={controlClasses} placeholder={placeholder} value={value} defaultValue={value === undefined ? defaultValue : undefined} aria-invalid={error ? true : undefined} aria-describedby={describedBy} onChange={handleChange} onKeyDown={handleKeyDown} />

  return <div className="flex min-w-0 flex-col gap-2">
    <label className="text-body font-medium text-ink" htmlFor={id}>{label}</label>
    {kbd ? <div className="relative">{control}<kbd className="pointer-events-none absolute right-3 top-3 text-caption text-ink-muted">{kbd}</kbd></div> : control}
    {(hint || recommendedLength !== undefined) && <div className="flex items-baseline gap-2">
      {hint && <p className="m-0 text-meta text-ink-subtle" id={hintId}>{hint}</p>}
      {recommendedLength !== undefined && <span className={`ml-auto inline-flex items-center gap-1 whitespace-nowrap text-meta tabular-nums transition-colors motion-reduce:transition-none ${over ? 'text-warning' : 'text-ink-subtle'}`} id={countId}>
        {over && <Icon name="alert-triangle" size={16} />}
        <span>{count} / {recommendedLength}</span>
        {over && <span> · Longer than recommended</span>}
      </span>}
    </div>}
    {recommendedLength !== undefined && <span className="sr-only" role="status" aria-live="polite">{announcement}</span>}
    {error && <p className="m-0 flex items-center gap-2 text-meta text-danger" id={errorId}><Icon name="x-circle" size={16} label="Error" />{error}</p>}
  </div>
}
