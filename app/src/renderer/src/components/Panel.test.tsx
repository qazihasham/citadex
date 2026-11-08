// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import { renderWithTooltipProvider as render } from './test-utils'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { Panel, PanelSection } from './Panel'

test('renders a panel with named sections, actions, content and footer', () => {
  render(<Panel title="Sources" side="right" width={320} actions={<button>Refresh</button>} footer={<button>Add source</button>}><PanelSection title="Library">One source</PanelSection><PanelSection title="Notebook">Another source</PanelSection></Panel>)
  expect(screen.getByRole('region', { name: 'Sources' })).toBeDefined()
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
  await user.click(screen.getByRole('button', { name: 'Expand Studio' }))
  await user.click(screen.getByRole('button', { name: 'Audio' }))
  expect(onExpand).toHaveBeenCalledOnce()
  expect(onClick).toHaveBeenCalledOnce()
  expect(screen.getByRole('navigation', { name: 'Studio' })).toBeDefined()
})
