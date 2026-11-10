import { useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { Button } from './Button'
import { Icon } from './Icon'
import { IconButton } from './IconButton'

type ComposerProps = {
  placeholder?: string
  meta?: string
  value?: string
  onChange?: (value: string) => void
  onSend?: (text: string) => void
  onSettings?: (() => void) | false
}

export function Composer({ placeholder = 'Ask a question or create something', meta, value: controlledValue, onChange, onSend, onSettings }: ComposerProps) {
  const [internalValue, setInternalValue] = useState('')
  const value = controlledValue ?? internalValue
  const setValue = (nextValue: string) => {
    if (controlledValue === undefined) setInternalValue(nextValue)
    onChange?.(nextValue)
  }
  const send = () => {
    const message = value.trim()
    if (!message) return
    onSend?.(message)
    setValue('')
  }
  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => setValue(event.currentTarget.value)
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send()
    }
  }

  return <div className="@container flex w-full flex-col gap-2" data-area="composer">
    <div className="flex min-h-12 w-full items-center gap-1 rounded-pill border border-line-strong bg-surface-1 p-1 pl-4 shadow-composer transition-colors focus-within:border-line-focus">
      {onSettings !== false && <IconButton icon="settings" label="Chat settings" className="size-9 min-h-9 p-0" onClick={typeof onSettings === 'function' ? onSettings : undefined} />}
      <textarea aria-label={placeholder} placeholder={placeholder} value={value} onChange={handleChange} onKeyDown={handleKeyDown} rows={1} className="composer-input field-sizing-content min-w-0 flex-1 resize-none overflow-y-auto bg-transparent p-0 text-body text-ink outline-none placeholder:text-ink-subtle focus-visible:outline-none" />
      {meta && <span className="whitespace-nowrap px-2 text-caption text-ink-subtle host-narrow:hidden">{meta}</span>}
      <Button type="button" variant="primary" disabled={!value.trim()} aria-label="Send" className="size-9 min-h-9 p-0" onClick={send}><Icon name="arrow-up" /></Button>
    </div>
    <p className="m-0 truncate px-4 text-center text-caption text-ink-subtle">AI responses may be inaccurate. Verify important details with your sources.</p>
  </div>
}
