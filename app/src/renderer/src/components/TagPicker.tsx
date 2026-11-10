import { useEffect, useId, useRef, useState, type ReactElement } from 'react'
import { Checkbox } from './Checkbox'
import { Icon } from './Icon'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from './ui/popover'

export type TagPickerProps = { tags: string[]; value: string[]; mixed?: string[]; onChange: (next: string[]) => void; onCreate: (name: string) => void; children?: ReactElement; open?: boolean; onOpenChange?: (open: boolean) => void; anchor?: HTMLButtonElement }
const keyFor = (name: string) => name.trim().toLocaleLowerCase()
const optionKey = (option: { name: string; create: boolean }) => option.create ? 'create' : `tag:${keyFor(option.name)}`

export function TagPicker({ tags, value, mixed = [], onChange, onCreate, children, open: controlledOpen, onOpenChange, anchor }: TagPickerProps) {
  const id = useId()
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = (next: boolean) => { setInternalOpen(next); onOpenChange?.(next) }
  const trigger = () => anchor ?? document.getElementById(`${id}-trigger`)
  const [query, setQuery] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [activeKey, setActiveKey] = useState('')
  const tabbing = useRef(false)
  const selected = (name: string) => value.some(tag => keyFor(tag) === keyFor(name))
  const isMixed = (name: string) => !selected(name) && mixed.some(tag => keyFor(tag) === keyFor(name))
  const names = [...new Map([...tags, ...value, ...mixed].map(tag => [keyFor(tag), tag.trim()])).values()].filter(Boolean)
  const matches = names.filter(tag => keyFor(tag).includes(keyFor(query))).sort((a, b) => Number(selected(b)) - Number(selected(a)) || a.localeCompare(b))
  const options = matches.map(name => ({ name, create: false }))
  if (query.trim() && !names.some(name => keyFor(name) === keyFor(query))) options.push({ name: query.trim(), create: true })
  const activeIndex = Math.max(0, options.findIndex(option => optionKey(option) === activeKey))
  const activeId = options[activeIndex] ? `${id}-option-${activeIndex}` : undefined
  useEffect(() => {
    if (open && activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' })
  }, [activeId, open])
  const toggle = (name: string) => {
    const removed = selected(name)
    onChange(removed ? value.filter(tag => keyFor(tag) !== keyFor(name)) : [...value, name])
    setAnnouncement(`${removed ? 'Removed' : 'Tagged'} ${name}`)
  }
  const choose = (option: typeof options[number]) => {
    setActiveKey(`tag:${keyFor(option.name)}`)
    if (option.create) {
      onCreate(option.name)
      onChange([...value, option.name])
      setAnnouncement(`Tagged ${option.name}`)
      setQuery('')
    } else toggle(option.name)
  }
  return <Popover open={open} onOpenChange={next => { setOpen(next); if (next) { setQuery(''); setAnnouncement(''); setActiveKey('') } }}>
    {anchor ? <PopoverAnchor virtualRef={{ current: anchor }} /> : <PopoverTrigger asChild id={`${id}-trigger`}>{children}</PopoverTrigger>}
    <PopoverContent data-area="tag-picker" className="menu-surface flex max-h-(--radix-popover-content-available-height) w-(--popover-w) flex-col" onOpenAutoFocus={event => { event.preventDefault(); setQuery(''); setAnnouncement(''); setActiveKey(''); document.getElementById(`${id}-input`)?.focus() }} onCloseAutoFocus={event => {
      if (tabbing.current || anchor) event.preventDefault()
      if (anchor && !tabbing.current) anchor.focus()
      tabbing.current = false
    }} onKeyDown={event => {
      if (event.key === 'Tab') {
        tabbing.current = true
        trigger()?.focus()
        setOpen(false)
        if (event.shiftKey) event.preventDefault()
      }
    }}>
      <input id={`${id}-input`} aria-label="Find or create a tag" placeholder="Find or create a tag" role="combobox" aria-expanded={open} aria-autocomplete="list" aria-controls={`${id}-list`} aria-activedescendant={activeId} value={query} onChange={event => { setQuery(event.currentTarget.value); setActiveKey('') }} onKeyDown={event => {
        if (event.nativeEvent.isComposing) return
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          event.preventDefault()
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (activeIndex + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
          if (options[next]) setActiveKey(optionKey(options[next]))
        } else if (event.key === 'Enter' && options[activeIndex]) {
          event.preventDefault()
          choose(options[activeIndex])
        } else if (event.key === ' ' && options[activeIndex] && !options[activeIndex].create && (query.length === 0 || (event.currentTarget.selectionStart === query.length && event.currentTarget.selectionEnd === query.length))) {
          event.preventDefault()
          choose(options[activeIndex])
        }
      }} className="menu-row w-full border-0 bg-bg-well text-menu outline-none focus-visible:focus-ring focus-inset rounded-menu-row" />
      <div aria-hidden="true" className="menu-separator" />
      <div id={`${id}-list`} role="listbox" aria-label="Tags" aria-multiselectable="true" className="min-h-0 overflow-y-auto">
        {names.length === 0 && !query.trim() && <p className="m-0 px-menu-row-x py-2 text-menu text-ink-muted">No tags yet. Type to create one.</p>}
        {options.map((option, index) => <div key={optionKey(option)} id={`${id}-option-${index}`} role="option" aria-selected={!option.create && selected(option.name)} aria-checked={option.create ? undefined : isMixed(option.name) ? 'mixed' : selected(option.name)} data-active={index === activeIndex ? 'true' : undefined} onMouseDown={event => event.preventDefault()} onClick={() => choose(option)} onPointerMove={() => { if (window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches) setActiveKey(optionKey(option)) }} className="menu-row flex cursor-pointer items-center">
          {option.create ? <Icon name="plus" size="menu" className="text-ink-muted" /> : <span aria-hidden="true" inert className="pointer-events-none shrink-0"><Checkbox checked={isMixed(option.name) ? 'indeterminate' : selected(option.name)} className="min-h-0 w-auto p-0" /></span>}
          <span className="min-w-0 truncate">{option.create ? `Create “${option.name}”` : option.name}</span>
        </div>)}
      </div>
      <span role="status" aria-live="polite" className="sr-only">{announcement}</span>
    </PopoverContent>
  </Popover>
}
