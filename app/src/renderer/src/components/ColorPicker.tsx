import { useRef, useState, type KeyboardEvent } from 'react'
import { appIconColorClasses } from './AppIcon'
import { Icon } from './Icon'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { TooltipProvider } from './ui/tooltip'
import { Tooltip } from './Tooltip'

const projectHues = [
  { value: 'project-ruby', name: 'Ruby' },
  { value: 'project-copper', name: 'Copper' },
  { value: 'project-bronze', name: 'Bronze' },
  { value: 'project-moss', name: 'Moss' },
  { value: 'project-pine', name: 'Pine' },
  { value: 'project-ocean', name: 'Ocean' },
  { value: 'project-violet', name: 'Violet' },
  { value: 'project-plum', name: 'Plum' },
  { value: 'project-wine', name: 'Wine' },
  { value: 'project-cocoa', name: 'Cocoa' },
] as const

type ProjectHue = typeof projectHues[number]['value']
type ColorPickerProps = { value: ProjectHue; onChange: (value: ProjectHue) => void; label: string; disabled?: boolean }

export function ColorPicker({ value, onChange, label, disabled = false }: ColorPickerProps) {
  const [open, setOpen] = useState(false)
  const swatchRefs = useRef<Array<HTMLButtonElement | null>>([])
  const selectedHue = projectHues.find(hue => hue.value === value) ?? projectHues[0]
  const focusHue = (nextIndex: number) => swatchRefs.current[(nextIndex + projectHues.length) % projectHues.length]?.focus()

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | undefined
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = index + 1
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = index - 1
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = projectHues.length - 1
    if (nextIndex !== undefined) {
      event.preventDefault()
      focusHue(nextIndex)
    }
  }

  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <button type="button" aria-haspopup="dialog" aria-label={`${label}: ${selectedHue.name}. Change`} aria-expanded={open} disabled={disabled} className="grid size-10 place-items-center rounded-full ease-citadex duration-press transition-transform hover:bg-hover focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg active:press-scale disabled:bg-surface-3 disabled:active:transform-none motion-reduce:transform-none">
        <span aria-hidden="true" className={`size-6 rounded-full ring-1 ring-inset ring-line-strong ${appIconColorClasses[selectedHue.value]}`} />
      </button>
    </PopoverTrigger>
    <PopoverContent aria-label={label} onKeyDownCapture={event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
      }
    }} onOpenAutoFocus={event => {
      event.preventDefault()
      focusHue(projectHues.findIndex(hue => hue.value === value))
    }} className="w-auto p-3">
      <TooltipProvider><div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-2">
        {projectHues.map((hue, index) => <Tooltip key={hue.value} label={hue.name}>
          <button ref={element => { swatchRefs.current[index] = element }} type="button" role="radio" aria-label={hue.name} aria-checked={value === hue.value} onKeyDown={event => handleKeyDown(event, index)} onClick={() => {
            onChange(hue.value)
            setOpen(false)
          }} className="group grid size-10 place-items-center rounded-full ease-citadex duration-press transition-transform hover:bg-hover focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-3 active:press-scale motion-reduce:transform-none">
            <span aria-hidden="true" className={`grid size-8 place-items-center rounded-full ${appIconColorClasses[hue.value]} ${value === hue.value ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface-3' : ''}`}>
              {value === hue.value && <Icon name="check" size={16} className="stroke-2 text-on-saturated" />}
            </span>
          </button>
        </Tooltip>)}
      </div></TooltipProvider>
    </PopoverContent>
  </Popover>
}
