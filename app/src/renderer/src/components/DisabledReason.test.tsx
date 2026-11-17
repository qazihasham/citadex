// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { Button } from './Button'
import { Checkbox } from './Checkbox'
import { IconButton } from './IconButton'
import { Menu } from './Menu'
import { SegmentedControl } from './SegmentedControl'
import { Select } from './Select'
import { SourceRow } from './SourceRow'
import { StudioTile } from './StudioTile'
import { Tooltip } from './Tooltip'
import { TooltipProvider } from './ui/tooltip'

const renderWithTooltips = (ui: React.ReactNode) => render(<TooltipProvider>{ui}</TooltipProvider>)

afterEach(cleanup)

test('a disabled Button with a reason stays focusable, shows the reason on hover and links it with aria-describedby', async () => {
  const user = userEvent.setup()
  renderWithTooltips(<Button disabledReason="Choose at least one Source">Generate now</Button>)
  const button = screen.getByRole('button', { name: 'Generate now' })
  expect(button.getAttribute('aria-disabled')).toBe('true')
  expect(button.hasAttribute('disabled')).toBe(false)
  const describedBy = button.getAttribute('aria-describedby')
  expect(describedBy).toBeTruthy()
  expect(document.getElementById(describedBy!)?.textContent).toBe('Choose at least one Source')
  await user.hover(button)
  expect((await screen.findByRole('tooltip')).textContent).toBe('Choose at least one Source')
})

test('a disabled Button with a reason shows the reason on keyboard focus and ignores presses', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  renderWithTooltips(<Button disabledReason="Reading this deck" onClick={onClick}>Make video</Button>)
  const button = screen.getByRole('button', { name: 'Make video' })
  await user.tab()
  expect(document.activeElement).toBe(button)
  expect((await screen.findByRole('tooltip')).textContent).toBe('Reading this deck')
  await user.keyboard('{Enter}')
  await user.keyboard(' ')
  await user.click(button)
  expect(onClick).not.toHaveBeenCalled()
})

test('a Button with a reason but disabled=false behaves as enabled', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  renderWithTooltips(<Button disabled={false} disabledReason="Not now" onClick={onClick}>Save</Button>)
  const button = screen.getByRole('button', { name: 'Save' })
  expect(button.hasAttribute('aria-disabled')).toBe(false)
  await user.click(button)
  expect(onClick).toHaveBeenCalledOnce()
})

test('disabled Buttons use fine-hover and the pointer-events-free aria-disabled treatment', () => {
  renderWithTooltips(<Button variant="primary" disabledReason="Why">Go</Button>)
  const classes = screen.getByRole('button', { name: 'Go' }).className
  expect(classes).not.toMatch(/(?:^|[\s:])hover:/)
  expect(classes).toContain('fine-hover:')
})

test('an IconButton with a reason is aria-disabled, ignores presses and shows the reason in a Tooltip', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  renderWithTooltips(<IconButton icon="trash" label="Delete source" disabledReason="Choose a Source first" onClick={onClick} />)
  const button = screen.getByRole('button', { name: 'Delete source' })
  expect(button.getAttribute('aria-disabled')).toBe('true')
  expect(button.hasAttribute('disabled')).toBe(false)
  expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe('Choose a Source first')
  await user.click(button)
  expect(onClick).not.toHaveBeenCalled()
  await user.unhover(button)
  act(() => button.blur())
  await user.tab()
  expect((await screen.findByRole('tooltip')).textContent).toBe('Choose a Source first')
})

test('IconButton toggles use the surface-3 fill with an ink icon; disabled uses ink-subtle; sizes come from tokens', () => {
  renderWithTooltips(<>
    <IconButton icon="queue" label="Transcript" pressed />
    <IconButton icon="queue" label="Plain" />
    <IconButton icon="queue" label="Off" disabled />
    <IconButton icon="queue" label="Round" variant="round" />
    <IconButton icon="queue" label="Small" size="xs" />
  </>)
  const pressed = screen.getByRole('button', { name: 'Transcript' })
  expect(pressed.getAttribute('aria-pressed')).toBe('true')
  expect(pressed.classList.contains('bg-surface-3')).toBe(true)
  expect(pressed.classList.contains('text-ink')).toBe(true)
  expect(pressed.classList.contains('text-accent')).toBe(false)
  const plain = screen.getByRole('button', { name: 'Plain' })
  expect(plain.classList.contains('size-control-md')).toBe(true)
  expect(plain.className).not.toMatch(/(?:^|\s)(?:h-10|w-10|h-11|w-11)(?:\s|$)/)
  const off = screen.getByRole('button', { name: 'Off' })
  expect(off.classList.contains('text-ink-subtle')).toBe(true)
  expect(off.className).not.toMatch(/opacity-45/)
  expect(screen.getByRole('button', { name: 'Round' }).classList.contains('size-touch-target')).toBe(true)
  expect(screen.getByRole('button', { name: 'Small' }).classList.contains('size-control-xs')).toBe(true)
  for (const button of [pressed, plain, off]) expect(button.className).not.toMatch(/(?:^|[\s:])hover:/)
})

test('Menu with triggerSize xs renders a control-xs trigger', () => {
  renderWithTooltips(<Menu label="More options for Row" triggerIcon="more" triggerContext="Row" triggerSize="xs" items={[{ label: 'Rename' }]} />)
  expect(screen.getByRole('button', { name: 'More options for Row' }).classList.contains('size-control-xs')).toBe(true)
})

test('Select takes a hint and a disabledReason: the trigger stays focusable, does not open and explains itself in a Tooltip', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  renderWithTooltips(<Select label="Language" hint="Reading · 3 of 20 pages" disabledReason="Reading this deck" options={[{ value: 'en', label: 'English' }, { value: 'es', label: 'Español' }]} defaultValue="en" onChange={onChange} />)
  const trigger = screen.getByRole('combobox', { name: 'Language' })
  expect(screen.getByText('Reading · 3 of 20 pages')).toBeTruthy()
  expect(trigger.getAttribute('aria-disabled')).toBe('true')
  expect(trigger.hasAttribute('disabled')).toBe(false)
  const described = trigger.getAttribute('aria-describedby')!.split(' ').map(id => document.getElementById(id)?.textContent)
  expect(described).toContain('Reading this deck')
  expect(described).toContain('Reading · 3 of 20 pages')
  await user.click(trigger)
  expect(screen.queryByRole('listbox')).toBeNull()
  await user.keyboard('{ArrowDown}')
  await user.keyboard('{Enter}')
  await user.keyboard('E')
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(onChange).not.toHaveBeenCalled()
  await user.unhover(trigger)
  trigger.blur()
  await user.tab()
  expect(document.activeElement).toBe(trigger)
  expect((await screen.findByRole('tooltip')).textContent).toBe('Reading this deck')
})

test('a Select without a reason still opens', async () => {
  const user = userEvent.setup()
  renderWithTooltips(<Select label="Language" options={[{ value: 'en', label: 'English' }]} defaultValue="en" />)
  await user.click(screen.getByRole('combobox', { name: 'Language' }))
  expect(screen.getByRole('listbox')).toBeTruthy()
})

test('StudioTile keeps its description in the Tooltip, linked by aria-describedby, on a one-line min-h-control-lg tile', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  renderWithTooltips(<StudioTile label="Slide deck" description="A slide deck from your Sources." icon="slides" color="cobalt" onClick={onClick} />)
  const tile = screen.getByRole('button', { name: 'Slide deck' })
  expect(screen.queryByText('A slide deck from your Sources.', { selector: ':not(.sr-only)' })).toBeNull()
  expect(document.getElementById(tile.getAttribute('aria-describedby')!)?.textContent).toBe('A slide deck from your Sources.')
  expect(tile.classList.contains('min-h-control-lg')).toBe(true)
  expect(tile.className).not.toMatch(/min-h-16|line-clamp-2/)
  expect(tile.className).not.toMatch(/(?:^|[\s:])hover:/)
  expect(tile.parentElement?.hasAttribute('tabindex')).toBe(false)
  await user.hover(tile)
  expect((await screen.findByRole('tooltip')).textContent).toBe('A slide deck from your Sources.')
  await user.click(tile)
  expect(onClick).toHaveBeenCalledOnce()
})

test('a disabled StudioTile shows its reason, stays focusable and does nothing on press', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  renderWithTooltips(<StudioTile label="Video" description="A video." icon="video" color="teal" onClick={onClick} disabledReason="Reading this deck" />)
  const tile = screen.getByRole('button', { name: 'Video' })
  expect(tile.getAttribute('aria-disabled')).toBe('true')
  expect(tile.hasAttribute('disabled')).toBe(false)
  expect(tile.parentElement?.hasAttribute('tabindex')).toBe(false)
  await user.tab()
  expect(document.activeElement).toBe(tile)
  expect((await screen.findByRole('tooltip')).textContent).toBe('Reading this deck')
  await user.keyboard('{Enter}')
  await user.click(tile)
  expect(onClick).not.toHaveBeenCalled()
})

test('SourceRow explains a disabled checkbox through the shared mechanism, without a tabbable wrapper', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  const { container } = renderWithTooltips(<SourceRow name="Methods.pdf" icon="doc" status="reading" onChange={onChange} />)
  const box = screen.getByRole('checkbox', { name: 'Include Methods.pdf' })
  expect(box.getAttribute('aria-disabled')).toBe('true')
  expect(container.querySelector('span[tabindex]')).toBeNull()
  await user.click(box)
  expect(onChange).not.toHaveBeenCalled()
  await user.unhover(box)
  act(() => box.blur())
  await user.tab()
  expect(document.activeElement).toBe(box)
  expect((await screen.findByRole('tooltip')).textContent).toBe('Reading in progress')
})

test('Checkbox with a reason ignores presses', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  renderWithTooltips(<Checkbox aria-label="Include" disabledReason="Nothing to include" onChange={onChange} />)
  const box = screen.getByRole('checkbox', { name: 'Include' })
  await user.click(box)
  await user.keyboard('{Enter}')
  await user.keyboard(' ')
  expect(onChange).not.toHaveBeenCalled()
  expect(box.getAttribute('aria-checked')).toBe('false')
})

test('SegmentedControl segments use the shared mechanism (no wrapper span, reason in Tooltip, no press)', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  const { container } = renderWithTooltips(<SegmentedControl label="Host count" options={[{ value: '2', label: '2' }, { value: '4', label: '4', disabled: true, disabledReason: 'This GPU does not have enough memory.' }]} value="2" onChange={onChange} />)
  const four = screen.getByRole('button', { name: '4' })
  expect(four.getAttribute('aria-disabled')).toBe('true')
  expect(document.getElementById(four.getAttribute('aria-describedby')!)?.textContent).toBe('This GPU does not have enough memory.')
  expect(container.querySelectorAll('span[tabindex]').length).toBe(0)
  await user.click(four)
  expect(onChange).not.toHaveBeenCalled()
  await user.unhover(four)
  act(() => four.blur())
  act(() => four.focus())
  expect((await screen.findByRole('tooltip')).textContent).toBe('This GPU does not have enough memory.')
})

test('Tooltip content is capped by the tooltip-max-w token and does not animate on instant-open', async () => {
  const user = userEvent.setup()
  renderWithTooltips(<Tooltip label="Help"><button type="button">Trigger</button></Tooltip>)
  await user.tab()
  const tooltip = await screen.findByRole('tooltip')
  const content = tooltip.closest('[data-slot], [data-state]') as HTMLElement
  const classes = [content, tooltip, ...Array.from(document.querySelectorAll('.tooltip-surface'))].map(node => node.className).join(' ')
  expect(classes).toContain('max-w-tooltip')
  expect(classes).not.toContain('max-w-80')
})
