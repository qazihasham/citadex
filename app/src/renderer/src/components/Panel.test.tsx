// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { renderWithTooltipProvider as render } from './test-utils'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { Panel, PanelHeader, PanelSection } from './Panel'
import { IconButton } from './IconButton'

afterEach(cleanup)

test('PanelHeader keeps a fixed token height including its hairline with a collapse action', () => {
  render(<PanelHeader title="Studio" headingId="studio-title" actions={<IconButton icon="panel-right" label="Collapse Studio" />} />)
  const header = screen.getByRole('heading', { name: 'Studio' }).parentElement!
  expect(header.classList.contains('h-(--panel-header)')).toBe(true)
  expect(header.classList.contains('box-border')).toBe(true)
  expect(header.classList.contains('shrink-0')).toBe(true)
  expect(header.classList.contains('items-center')).toBe(true)
  expect(header.classList.contains('border-b')).toBe(true)
  expect(screen.getByRole('button', { name: 'Collapse Studio' })).toBeDefined()
})

test('renders a panel with named sections, actions, content and footer', () => {
  render(<Panel title="Sources" area="sources-panel" side="right" width={320} actions={<button>Refresh</button>} footer={<button>Add source</button>}><PanelSection area="notebook-sources" title="Library">One source</PanelSection><PanelSection title="Notebook">Another source</PanelSection></Panel>)
  expect(screen.getByRole('region', { name: 'Sources' })).toBeDefined()
  expect(document.querySelectorAll('[data-area="sources-panel"]')).toHaveLength(1)
  expect(document.querySelectorAll('[data-area="notebook-sources"]')).toHaveLength(1)
  expect(screen.getByRole('region', { name: 'Library' })).toBeDefined()
  expect(screen.getByText('Another source')).toBeDefined()
})

test('collapses the panel and exposes rail actions', async () => {
  const user = userEvent.setup()
  const onCollapse = vi.fn()
  const onExpand = vi.fn()
  const onClick = vi.fn()
  const { rerender } = render(<Panel title="Studio" onCollapse={onCollapse} />)
  await user.click(screen.getByRole('button', { name: 'Collapse Studio' }))
  expect(onCollapse).toHaveBeenCalledOnce()
  rerender(<Panel title="Studio" collapsed onExpand={onExpand} rail={[{ icon: 'play', label: 'Audio', onClick }]} />)
  expect(document.querySelector('[data-area="rail"]')).not.toBeNull()
  await user.click(screen.getByRole('button', { name: 'Expand Studio' }))
  await user.click(screen.getByRole('button', { name: 'Audio' }))
  expect(onExpand).toHaveBeenCalledOnce()
  expect(onClick).toHaveBeenCalledOnce()
  expect(screen.getByRole('navigation', { name: 'Studio' })).toBeDefined()
})
