import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { bundledFontFamilies, loadBundledFont } from '../scene/fonts'
import { Button } from './Button'
import { Icon } from './Icon'
import { SearchField } from './SearchField'
import { Skeleton } from './Skeleton'
import { Command } from './ui/command'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

export type LocalFont = { family: string }
export type LocalFontsReader = () => Promise<LocalFont[]>

export async function queryInstalledFontFamilies(read?: LocalFontsReader): Promise<string[]> {
  const query = read ?? (window as Window & { queryLocalFonts?: LocalFontsReader }).queryLocalFonts
  if (!query) return []
  const fonts = await query()
  return [...new Set(fonts.map(font => font.family.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

type FontPickerProps = {
  label: string
  value: string
  onChange: (family: string) => void
  bundled?: readonly string[]
  system?: readonly string[] | null
  originalFont: string
  disabled?: boolean
}

type FontOption = { family: string; group: 'bundled' | 'system' }

export function FontPicker({ label, value, onChange, bundled = bundledFontFamilies, system: suppliedSystem, originalFont, disabled = false }: FontPickerProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(value)
  const [announcement, setAnnouncement] = useState('')
  const [discoveredSystem, setDiscoveredSystem] = useState<string[] | null>(null)
  const system = suppliedSystem === undefined ? discoveredSystem : suppliedSystem
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const filtered = useMemo(() => {
    const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
    const rank = (family: string) => {
      const lower = family.toLocaleLowerCase()
      const index = words.length ? lower.indexOf(words[0]) : 0
      const startsWord = !words.length || lower.split(/[^\p{L}\p{N}]+/u).some(word => word.startsWith(words[0]))
      return [startsWord ? 0 : 1, index]
    }
    const matches = (family: string) => words.every(word => family.toLocaleLowerCase().includes(word))
    const options: FontOption[] = [
      ...bundled.filter(matches).map(family => ({ family, group: 'bundled' as const })),
      ...(system ?? []).filter(family => !bundled.includes(family) && matches(family)).map(family => ({ family, group: 'system' as const })),
    ]
    return options.sort((a, b) => a.group === b.group ? rank(a.family)[0] - rank(b.family)[0] || rank(a.family)[1] - rank(b.family)[1] || a.family.localeCompare(b.family) : a.group === 'bundled' ? -1 : 1)
  }, [bundled, query, system])
  const selectedMissing = system !== null && !bundled.includes(value) && !system?.includes(value)
  const activeIndex = filtered.findIndex(option => option.family === active)
  const windowSize = 12
  const [start, setStart] = useState(0)
  const visible = filtered.slice(start, start + windowSize)
  const visibleBundled = visible.filter(option => option.group === 'bundled')
  const visibleSystem = visible.filter(option => option.group === 'system')

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
  }, [open])
  useEffect(() => {
    if (!open) return
    const timeout = window.setTimeout(() => setAnnouncement(`${filtered.length} ${filtered.length === 1 ? 'font' : 'fonts'}`), 300)
    return () => window.clearTimeout(timeout)
  }, [filtered.length, open, query])
  useEffect(() => {
    if (suppliedSystem !== undefined) return
    void queryInstalledFontFamilies().then(setDiscoveredSystem).catch(() => setDiscoveredSystem([]))
  }, [suppliedSystem])
  useEffect(() => {
    if (bundled.includes(value)) loadBundledFont(value)
  }, [bundled, value])
  useEffect(() => {
    for (const option of visible) if (option.group === 'bundled') loadBundledFont(option.family)
  }, [visible])

  const openPicker = () => {
    setQuery('')
    setStart(0)
    setActive(filtered.some(option => option.family === value) ? value : filtered[0]?.family ?? '')
    setOpen(true)
  }
  const choose = (family: string) => {
    onChange(family)
    setOpen(false)
    setQuery('')
    triggerRef.current?.focus()
  }
  const moveActive = (delta: number) => {
    if (!filtered.length) return
    const index = activeIndex < 0 ? 0 : (activeIndex + delta + filtered.length) % filtered.length
    setActive(filtered[index].family)
    if (index < start) setStart(index)
    if (index >= start + windowSize) setStart(index - windowSize + 1)
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveActive(event.key === 'ArrowDown' ? 1 : -1)
    } else if (event.key === 'Enter' && filtered[activeIndex]) {
      event.preventDefault()
      choose(filtered[activeIndex].family)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }
  }
  const onSearchChange = (next: string) => {
    setQuery(next)
    setStart(0)
    const nextMatches = [...bundled, ...(system ?? []).filter(family => !bundled.includes(family))].filter(family => family.toLocaleLowerCase().includes(next.trim().toLocaleLowerCase()))
    setActive(nextMatches[0] ?? '')
  }

  return <div className="flex min-w-0 flex-col gap-field-label-gap">
    <label id={`${id}-label`} htmlFor={`${id}-trigger`} className="field-label text-ink">{label}</label>
    <Popover open={open} onOpenChange={next => next ? openPicker() : setOpen(false)}>
      <PopoverTrigger asChild>
        <button ref={triggerRef} id={`${id}-trigger`} type="button" aria-labelledby={`${id}-label`} aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onKeyDown={event => {
          if (['Enter', ' ', 'ArrowDown'].includes(event.key)) { event.preventDefault(); openPicker() }
        }} className="field-control flex w-full min-w-0 items-center justify-between gap-2 border border-line-strong bg-bg-well text-left text-ink shadow-none outline-none transition-colors focus-visible:border-accent aria-expanded:border-accent disabled:bg-surface-3 disabled:text-ink-muted">
          <span className="min-w-0 flex-1 truncate" style={{ fontFamily: `"${value}", ${originalFont}` }}>{value}</span>
          <Icon name="chevron-down" size={16} className="shrink-0 text-ink-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label={`${label} options`} onOpenAutoFocus={event => { event.preventDefault(); inputRef.current?.focus() }} onCloseAutoFocus={event => event.preventDefault()} className="menu-surface min-w-(--radix-popover-trigger-width) max-w-menu p-menu-inset">
        <Command shouldFilter={false} className="min-w-0">
        <SearchField ref={inputRef} label="Search fonts" value={query} onChange={onSearchChange} onKeyDown={handleKeyDown} aria-controls={`${id}-list`} aria-activedescendant={filtered[activeIndex] ? `${id}-option-${active}` : undefined} />
        <div id={`${id}-list`} ref={listRef} role="listbox" aria-label="Fonts" tabIndex={-1} onScroll={event => {
          const rowHeight = Number.parseFloat(getComputedStyle(event.currentTarget).getPropertyValue('--menu-row'))
          if (!rowHeight) return
          setStart(Math.max(0, Math.min(filtered.length - windowSize, Math.floor(event.currentTarget.scrollTop / rowHeight))))
        }} className="max-h-(--radix-popover-content-available-height) overflow-y-auto outline-none">
          {start > 0 && <div aria-hidden="true" style={{ height: `calc(var(--menu-row) * ${start})` }} />}
          {visibleBundled.length > 0 && <div role="group" aria-label="Bundled with Citadex">
            <div className="menu-header cx-text-overline" role="presentation">Bundled with Citadex</div>
            {visibleBundled.map(option => <button key={option.family} id={`${id}-option-${option.family}`} type="button" role="option" aria-selected={value === option.family} data-active={active === option.family ? 'true' : undefined} onMouseEnter={() => setActive(option.family)} onClick={() => choose(option.family)} style={{ fontFamily: `"${option.family}", ${originalFont}` }} className="menu-row flex w-full cursor-pointer items-center justify-between text-left">
              <span className="min-w-0 flex-1 truncate">{option.family}</span>
              {value === option.family && <Icon name="check" size="menu" className="text-accent" />}
            </button>)}
          </div>}
          {visibleSystem.length > 0 && <div role="group" aria-label="On this computer">
            <div className="menu-header cx-text-overline" role="presentation">On this computer</div>
            {visibleSystem.map(option => <button key={option.family} id={`${id}-option-${option.family}`} type="button" role="option" aria-selected={value === option.family} data-active={active === option.family ? 'true' : undefined} onMouseEnter={() => setActive(option.family)} onClick={() => choose(option.family)} style={{ fontFamily: `"${option.family}", ${originalFont}` }} className="menu-row flex w-full cursor-pointer items-center justify-between text-left">
              <span className="min-w-0 flex-1 truncate">{option.family}</span>
              {value === option.family && <Icon name="check" size="menu" className="text-accent" />}
            </button>)}
          </div>}
          {start + windowSize < filtered.length && <div aria-hidden="true" style={{ height: `calc(var(--menu-row) * ${filtered.length - start - windowSize})` }} />}
          {filtered.length === 0 && <div className="flex flex-col items-center gap-2 p-2 text-menu text-ink-subtle">{query ? `No fonts match "${query}"` : 'No fonts available'}{query && <Button type="button" variant="ghost" size="sm" onClick={() => onSearchChange('')}>Clear search</Button>}</div>}
          {system === null && <div className="flex flex-col gap-1 p-2"><Skeleton className="h-menu-row w-full" /><Skeleton className="h-menu-row w-full" /></div>}
          {system !== null && system.length === 0 && <p className="m-0 p-2 text-caption text-ink-subtle">Fonts on this computer aren&apos;t available</p>}
        </div>
        <span className="sr-only" aria-live="polite">{announcement}</span>
        </Command>
      </PopoverContent>
    </Popover>
    {system?.includes(value) && <p className="m-0 mt-space-1 text-caption text-ink-subtle">On this computer</p>}
    {selectedMissing && <p role="alert" className="m-0 flex items-center gap-2 text-meta text-danger"><Icon name="x-circle" size={16} label="Error" />{value} isn&apos;t installed on this computer. Videos and decks use {originalFont} instead.</p>}
  </div>
}
