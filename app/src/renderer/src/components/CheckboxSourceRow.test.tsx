// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { Checkbox } from './Checkbox'
import { SourceRow } from './SourceRow'
import { Menu } from './Menu'
import { Badge } from './Badge'
import { Progress } from './Progress'

afterEach(cleanup)

test('an unchecked Checkbox keeps its visible box when toggled', async () => {
  const user = userEvent.setup()
  render(<Checkbox>Include source</Checkbox>)
  const checkbox = screen.getByRole('checkbox', { name: 'Include source' })
  const box = checkbox.querySelector('[data-slot="checkbox-box"]')
  expect(checkbox.getAttribute('aria-checked')).toBe('false')
  expect(box).not.toBeNull()
  expect(box?.classList.contains('border')).toBe(true)
  await user.click(checkbox)
  await user.click(checkbox)
  expect(checkbox.getAttribute('aria-checked')).toBe('false')
  expect(checkbox.querySelector('[data-slot="checkbox-box"]')).toBe(box)
})

test('Checkbox toggles with Space and does not toggle when disabled', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<><Checkbox onChange={onChange}>Include source</Checkbox><Checkbox disabled>Unavailable</Checkbox></>)
  const checkbox = screen.getByRole('checkbox', { name: 'Include source' })
  await user.tab()
  await user.keyboard(' ')
  expect(checkbox.getAttribute('aria-checked')).toBe('true')
  await user.tab()
  await user.keyboard(' ')
  expect((screen.getByRole('checkbox', { name: 'Unavailable' }) as HTMLButtonElement).disabled).toBe(true)
  expect(onChange).toHaveBeenCalledWith(true)
})

test('SourceRow exposes the include name, busy states, disabled reason, retry, and one status badge', async () => {
  const user = userEvent.setup()
  const onRetry = vi.fn()
  const { rerender } = render(<SourceRow name="Study.pdf" icon="doc" status="reading" progress={{ current: 4, total: 18 }} />)
  expect(screen.getByRole('group', { name: 'Study.pdf' }).getAttribute('aria-busy')).toBe('true')
  expect(screen.getByText('Reading · 4 of 18 pages')).toBeDefined()
  expect(screen.getByRole('checkbox', { name: 'Include Study.pdf' }).getAttribute('aria-disabled')).toBe('true')

  rerender(<SourceRow name="Study.pdf" icon="doc" status="ready" disabledReason="Available when indexing finishes" />)
  expect(screen.getAllByText('Available when indexing finishes')).toHaveLength(1)
  const disabledCheckbox = screen.getByRole('checkbox', { name: 'Include Study.pdf' })
  expect(disabledCheckbox.getAttribute('aria-disabled')).toBe('true')
  expect(document.getElementById(disabledCheckbox.getAttribute('aria-describedby')!)?.textContent).toBe('Available when indexing finishes')
  expect(document.getElementById(disabledCheckbox.getAttribute('aria-describedby')!)?.classList.contains('sr-only')).toBe(false)
  await user.hover(disabledCheckbox)
  expect((await screen.findByRole('tooltip')).textContent).toContain('Available when indexing finishes')

  rerender(<SourceRow name="Study.pdf" icon="doc" status="failed" error="The PDF could not be read." onRetry={onRetry} notebookOnly path="C:/Research/Study.pdf" changedOnDisk />)
  expect(screen.getByRole('group', { name: 'Study.pdf' }).getAttribute('aria-busy')).toBe(null)
  expect(screen.getByRole('button', { name: 'Retry Study.pdf' })).toBeDefined()
  expect(screen.getAllByText(/^(Failed|Changed on disk)$/)).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Retry Study.pdf' }))
  expect(onRetry).toHaveBeenCalledOnce()
})

test('Badge is plain text and Progress exposes determinate and indeterminate values', () => {
  const { container } = render(<><Badge tone="warning">Changed on disk</Badge><Progress value={25} max={50} label="Indexing sources" /><Progress label="Preparing sources" /></>)
  expect(screen.getByText('Changed on disk').tagName).toBe('SPAN')
  expect(screen.queryByRole('button')).toBeNull()
  const [determinate, indeterminate] = screen.getAllByRole('progressbar')
  expect(determinate.getAttribute('aria-valuenow')).toBe('25')
  expect(determinate.getAttribute('aria-valuemax')).toBe('50')
  expect(indeterminate.hasAttribute('aria-valuenow')).toBe(false)
  expect(container.querySelectorAll('[data-slot="progress"]')).toHaveLength(2)
})

test('Progress scales its indicator against max', () => {
  const markup = renderToStaticMarkup(<Progress value={5} max={5} label="Indexing sources" />)
  expect(markup).toContain('style="transform:translateX(-0%)"')
})

test('SourceRow describes reading progress in pages, slides, or sheets', () => {
  render(<><SourceRow name="Paper.pdf" icon="doc" status="reading" progress={{ current: 4, total: 18 }} /><SourceRow name="Deck.pptx" icon="slides" status="reading" progress={{ current: 4, total: 18 }} /><SourceRow name="Data.xlsx" icon="spreadsheet" status="reading" progress={{ current: 4, total: 18 }} /></>)
  expect(screen.getByText('Reading · 4 of 18 pages')).toBeDefined()
  expect(screen.getByText('Reading · 4 of 18 slides')).toBeDefined()
  expect(screen.getByText('Reading · 4 of 18 sheets')).toBeDefined()
})

test('Notebook-only SourceRow keeps its mark accessible beside a long truncated name', async () => {
  const user = userEvent.setup()
  render(<SourceRow name="A very long academic source title that should truncate.pdf" icon="doc" notebookOnly path="C:/Research/source.pdf" />)
  const mark = screen.getByRole('img', { name: 'Notebook-only · read from C:/Research/source.pdf, not in your Library' })
  expect(mark).toBeDefined()
  expect(mark.getAttribute('aria-label')).toBe('Notebook-only · read from C:/Research/source.pdf, not in your Library')
  await user.hover(mark)
  expect((await screen.findByRole('tooltip')).textContent).toContain('Notebook-only · read from C:/Research/source.pdf, not in your Library')
  expect(screen.getByRole('checkbox', { name: 'Include A very long academic source title that should truncate.pdf' })).toBeDefined()
})

test('SourceRow truncates its Source name without a title and keeps the open action', async () => {
  const user = userEvent.setup()
  const onOpen = vi.fn()
  const name = 'A long Source name.pdf'
  render(<SourceRow name={name} icon="doc" onOpen={onOpen} />)
  const nameButton = screen.getByRole('button', { name })
  expect(nameButton.hasAttribute('title')).toBe(false)
  expect(nameButton.querySelector('.wrap-anywhere.pointer-events-auto')?.textContent).toBe(name)
  await user.click(nameButton)
  expect(onOpen).toHaveBeenCalledOnce()
})

test.each(['failed', 'changed'] as const)('SourceRow keeps the %s Badge under the name, outside the end controls', state => {
  const name = 'A very long academic Source title that keeps its width.pdf'
  render(<SourceRow name={name} icon="doc" notebookOnly path="C:/Research/source.pdf" changedOnDisk
    status={state === 'failed' ? 'failed' : 'ready'} error="The PDF could not be read."
    onOpen={() => {}} actions={<Menu label={`More options for ${name}`} triggerIcon="more" triggerContext={name} items={[]} />} />)
  const badge = screen.getByText(state === 'failed' ? 'Failed' : 'Changed on disk')
  const title = screen.getByRole('button', { name })
  const metaLine = badge.closest('p')
  expect(metaLine).not.toBeNull()
  expect(metaLine?.parentElement).toBe(title.parentElement?.parentElement)
  expect(screen.getByRole('button', { name: `More options for ${name}` }).parentElement?.contains(badge)).toBe(false)
  if (state === 'failed') expect(metaLine?.textContent).toContain('The PDF could not be read.')
})

test('a missing Notebook-only file shows File not found without a Badge and remains usable in Chat', () => {
  render(<SourceRow name="Missing.pdf" icon="doc" notebookOnly path="C:/Research/missing.pdf" missingOnDisk changedOnDisk />)
  expect(screen.getByText('File not found')).toBeDefined()
  expect(screen.queryByText('Changed on disk')).toBeNull()
  expect(screen.queryByText('Failed')).toBeNull()
  expect((screen.getByRole('checkbox', { name: 'Include Missing.pdf' }) as HTMLButtonElement).disabled).toBe(false)
})

test('an enriching Source stays tickable and explains the work in progress', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<SourceRow name="Study.pdf" icon="doc" enriching={{ step: 'figures', done: 3, total: 12 }} onChange={onChange} />)
  expect(screen.getByText('Enriching · figures 3 of 12')).toBeDefined()
  expect(screen.getByRole('img', { name: 'Enriching' })).toBeDefined()
  await user.hover(screen.getByText('Enriching · figures 3 of 12'))
  expect((await screen.findByRole('tooltip')).textContent).toBe('You can use this Source now. Adding equations, tables and figure descriptions.')
  const checkbox = screen.getByRole('checkbox', { name: 'Include Study.pdf' })
  expect((checkbox as HTMLButtonElement).disabled).toBe(false)
  await user.click(checkbox)
  expect(onChange).toHaveBeenCalledWith(false)
})

test('SourceRow pick-list title toggles its checkbox while onOpen keeps title navigation', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  const onOpen = vi.fn()
  const { rerender } = render(<SourceRow name="Methods.pdf" icon="doc" checked={false} onChange={onChange} />)
  const checkbox = screen.getByRole('checkbox', { name: 'Include Methods.pdf' })
  expect(screen.getAllByRole('checkbox')).toHaveLength(1)
  await user.click(screen.getByText('Methods.pdf'))
  expect(onChange).toHaveBeenCalledWith(true)
  onChange.mockClear()
  checkbox.focus()
  await user.keyboard(' ')
  expect(onChange).toHaveBeenCalledWith(true)
  onChange.mockClear()

  rerender(<SourceRow name="Methods.pdf" icon="doc" checked={false} onChange={onChange} onOpen={onOpen} />)
  await user.click(screen.getByRole('button', { name: 'Methods.pdf' }))
  expect(onOpen).toHaveBeenCalledOnce()
  expect(onChange).not.toHaveBeenCalled()
})
