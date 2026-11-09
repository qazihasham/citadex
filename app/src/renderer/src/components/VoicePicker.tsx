import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from './Icon'
import { IconButton } from './IconButton'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

export type PickerVoice = { id: string; name: string; description: string; usedBy?: number }

type VoicePickerProps = {
  label: string
  voices: PickerVoice[]
  value: string
  onChange: (id: string) => void
  previewingId: string | null
  onTogglePreview: (id: string) => void
  onClose: () => void
}

export function VoicePicker({ label, voices, value, onChange, previewingId, onTogglePreview, onClose }: VoicePickerProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [activeId, setActiveId] = useState(value)
  const listRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const tabbing = useRef(false)
  const search = useRef({ text: '', time: 0 })
  useEffect(() => {
    if (open) document.getElementById(`${id}-${activeId}`)?.scrollIntoView({ block: 'nearest' })
  }, [activeId, id, open])
  const changeOpen = (next: boolean) => {
    setOpen(next)
    if (next) {
      setActiveId(voices.some(voice => voice.id === value) ? value : voices[0]?.id ?? '')
      search.current = { text: '', time: 0 }
    }
    if (!next) onClose()
  }
  const choose = (voiceId: string) => {
    onChange(voiceId)
    changeOpen(false)
  }

  return <div className="flex min-w-0 flex-col gap-2">
    <label id={`${id}-label`} htmlFor={id} className="text-body font-medium text-ink">{label}</label>
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <button ref={triggerRef} id={id} type="button" aria-labelledby={`${id}-label`} aria-haspopup="listbox" aria-expanded={open} onKeyDown={event => {
          if (['Enter', ' ', 'ArrowDown'].includes(event.key)) {
            event.preventDefault()
            changeOpen(true)
          }
        }} className="flex min-h-13 w-full min-w-0 max-w-full items-center justify-between gap-2 rounded-md border border-line-strong bg-bg-well px-4 text-left text-body text-ink shadow-none outline-none transition-colors focus-visible:border-accent focus-visible:focus-ring aria-expanded:border-accent">
          <span className="min-w-0 flex-1 truncate">{voices.find(voice => voice.id === value)?.name}</span>
          <Icon name="chevron-down" size={16} className="text-ink-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="max-h-(--radix-popover-content-available-height) min-w-(--radix-popover-trigger-width) max-w-menu overflow-y-auto p-2" onOpenAutoFocus={event => {
        event.preventDefault()
        listRef.current?.focus()
      }} onCloseAutoFocus={event => {
        if (tabbing.current) event.preventDefault()
        tabbing.current = false
      }}>
        <div ref={listRef} role="listbox" tabIndex={-1} aria-labelledby={`${id}-label`} aria-activedescendant={voices.some(voice => voice.id === activeId) ? `${id}-${activeId}` : undefined} className="outline-none" onKeyDown={event => {
          if (event.key === 'Tab') {
            tabbing.current = true
            triggerRef.current?.focus()
            changeOpen(false)
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const index = voices.findIndex(voice => voice.id === activeId)
            const next = voices[(index + (event.key === 'ArrowDown' ? 1 : -1) + voices.length) % voices.length]
            if (next) setActiveId(next.id)
          } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault()
            const next = event.key === 'Home' ? voices[0] : voices.at(-1)
            if (next) setActiveId(next.id)
          } else if (event.key === 'Enter') {
            event.preventDefault()
            if (voices.some(voice => voice.id === activeId)) choose(activeId)
          } else if (event.key === ' ') {
            event.preventDefault()
            if (voices.some(voice => voice.id === activeId)) onTogglePreview(activeId)
          } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault()
            const now = event.timeStamp
            const text = (now - search.current.time < 1000 ? search.current.text : '') + event.key.toLocaleLowerCase()
            search.current = { text, time: now }
            const query = [...text].every(letter => letter === text[0]) ? text[0] : text
            const index = voices.findIndex(voice => voice.id === activeId)
            const ordered = [...voices.slice(index + 1), ...voices.slice(0, index + 1)]
            const match = ordered.find(voice => voice.name.toLocaleLowerCase().startsWith(query))
            if (match) setActiveId(match.id)
          }
        }}>
          {voices.map(voice => <div key={voice.id} id={`${id}-${voice.id}`} role="option" aria-selected={voice.id === value} onClick={() => choose(voice.id)} onPointerMove={() => {
            if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) setActiveId(voice.id)
          }} className={`grid voice-picker-option-grid min-h-10 cursor-pointer items-center gap-2 rounded-sm pr-1 pl-3 hover:bg-hover ${activeId === voice.id ? 'bg-hover' : ''}`}>
            <span className="flex min-w-0 items-baseline gap-1">
              <span className={`shrink-0 text-label ${voice.usedBy == null ? 'text-ink' : 'text-ink-muted'}`}>{voice.name}</span>
              <span className="truncate text-caption text-ink-subtle">· {previewingId === voice.id ? 'Playing preview' : voice.description}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {voice.usedBy != null && <span className="text-caption text-ink-subtle">used by Host {voice.usedBy}</span>}
              {voice.id === value && <Icon name="check" size={16} className="text-accent" />}
              <IconButton icon={previewingId === voice.id ? 'stop' : 'play'} label={`${previewingId === voice.id ? 'Stop' : 'Play'} preview of ${voice.name}`} pressed={previewingId === voice.id} tabIndex={-1} className={`size-7 min-h-7 p-0 *:size-4 ${previewingId === voice.id ? 'bg-surface-3' : ''}`} onPointerDown={event => event.preventDefault()} onClick={event => {
                event.stopPropagation()
                onTogglePreview(voice.id)
              }} />
            </span>
          </div>)}
        </div>
      </PopoverContent>
    </Popover>
  </div>
}
