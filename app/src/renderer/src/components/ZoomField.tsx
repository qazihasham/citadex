import { useState } from 'react'
import { IconButton } from './IconButton'
import { Menu } from './Menu'

export type ZoomValue = number | 'fit'

type ZoomFieldProps = {
  value: ZoomValue
  fitPercent: number
  onChange: (value: ZoomValue) => void
  min?: number
  max?: number
  presets?: ZoomValue[]
}

const defaultPresets: ZoomValue[] = ['fit', 50, 75, 100, 125, 150, 200, 300]

export function ZoomField({ value, fitPercent, onChange, min = 25, max = 400, presets = defaultPresets }: ZoomFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const shownPercent = value === 'fit' ? fitPercent : value
  const current = Math.min(max, Math.max(min, shownPercent))
  const numericPresets = [...new Set([min, ...presets.filter((preset): preset is number => typeof preset === 'number'), max])].sort((a, b) => a - b)
  const lower = numericPresets.filter(preset => preset < current).at(-1)
  const higher = numericPresets.find(preset => preset > current)
  const step = (direction: -1 | 1) => {
    const target = direction < 0 ? lower : higher
    if (target != null) onChange(target)
  }
  const inputValue = draft ?? `${shownPercent}%`

  const applyDraft = () => {
    if (draft == null) return
    const cleaned = draft.replace(/[^\d.]/g, '')
    const decimal = cleaned.indexOf('.')
    const normalized = decimal < 0 ? cleaned : `${cleaned.slice(0, decimal + 1)}${cleaned.slice(decimal + 1).replace(/\./g, '')}`
    const parsed = Number.parseFloat(normalized)
    if (Number.isFinite(parsed)) onChange(Math.min(max, Math.max(min, Math.round(parsed))))
    setDraft(null)
  }

  const menuItems = presets.map(preset => ({
    label: preset === 'fit' ? 'Fit width' : `${preset}%`,
    checked: preset === 'fit' ? value === 'fit' : value === preset,
    onSelect: () => { onChange(preset); setDraft(null) },
  }))

  return <div role="group" aria-label="Zoom" className="flex shrink-0 items-center gap-1">
    <IconButton icon="zoom-out" label="Zoom out" disabled={current <= min} onClick={() => step(-1)} />
    <div className={`flex w-zoom-field min-h-control-sm items-center rounded-md border border-transparent focus-within:border-line-strong focus-within:bg-well focus-within:focus-ring fine-hover:fine-hover:bg-hover ${menuOpen ? 'bg-hover' : ''}`}>
      <input
        type="text"
        inputMode="decimal"
        aria-label="Zoom level"
        aria-valuetext={`${shownPercent} percent`}
        value={inputValue}
        onChange={event => setDraft(event.currentTarget.value)}
        onFocus={event => { setDraft(`${shownPercent}%`); event.currentTarget.select() }}
        onBlur={() => setDraft(null)}
        onKeyDown={event => {
          if (event.key === 'Enter') { event.preventDefault(); applyDraft(); event.currentTarget.blur() }
          if (event.key === 'Escape') { event.preventDefault(); setDraft(null); event.currentTarget.blur() }
          if (event.altKey && event.key === 'ArrowDown') { event.preventDefault(); setMenuOpen(true); return }
          if (!event.altKey && event.key === 'ArrowUp') { event.preventDefault(); setDraft(null); step(1) }
          if (!event.altKey && event.key === 'ArrowDown') { event.preventDefault(); setDraft(null); step(-1) }
        }}
        className="min-w-0 flex-1 bg-transparent px-2 py-0 text-center text-label tabular-nums text-ink outline-none"
      />
      <Menu label="Zoom presets" trigger={<IconButton icon="chevron-down" label="Zoom presets" size="xs" className={menuOpen ? 'text-ink' : undefined} />} align="end" items={menuItems} open={menuOpen} onOpenChange={setMenuOpen} />
    </div>
    <IconButton icon="zoom-in" label="Zoom in" disabled={current >= max} onClick={() => step(1)} />
  </div>
}
