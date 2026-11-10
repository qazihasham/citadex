// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { FigureGrid } from './FigureGrid'

afterEach(cleanup)

test('opening a Figure calls back with its page and exposes its full caption', async () => {
  const onOpen = vi.fn()
  const user = userEvent.setup()
  render(<FigureGrid figures={[{ id: 'figure-1', src: 'figure.png', caption: 'A detailed figure caption from the Source', page: 4 }]} onOpen={onOpen} />)
  await user.click(screen.getByRole('button', { name: 'Figure on page 4: A detailed figure caption from the Source' }))
  expect(onOpen).toHaveBeenCalledWith(4)
})

test('finding and empty Figure states explain what is happening', () => {
  const { rerender, container } = render(<FigureGrid state="finding" />)
  expect(screen.getByText('Finding figures…')).toBeDefined()
  expect(container.querySelectorAll('.figure-grid > div')).toHaveLength(6)
  rerender(<FigureGrid state="empty" />)
  expect(screen.getByText('No figures found in this Source.')).toBeDefined()
})
