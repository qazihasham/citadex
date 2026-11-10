// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { OutputRow } from './OutputRow'
import { renderWithTooltipProvider as render } from './test-utils'

afterEach(cleanup)

test('failed OutputRow keeps its Badge at text width', () => {
  render(<OutputRow title="Failed overview" meta="Generation stopped" icon="play" color="berry" job={{ state: 'failed' }} />)

  expect(screen.getByText('Failed').className.split(' ')).toContain('self-start')
})

test('OutputRow truncates its Artifact name through TruncatedText without a title and keeps open action', async () => {
  const user = userEvent.setup()
  const onOpen = vi.fn()
  const title = 'A long Artifact title'
  render(<OutputRow title={title} meta="Ready" icon="play" color="berry" job={{ state: 'done' }} onOpen={onOpen} />)
  const nameButton = screen.getByRole('button', { name: `Open ${title}` })
  expect(nameButton.hasAttribute('title')).toBe(false)
  expect(nameButton.querySelector('.wrap-anywhere.pointer-events-auto')?.textContent).toBe(title)
  await user.click(nameButton)
  expect(onOpen).toHaveBeenCalledOnce()
})
