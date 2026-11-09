// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { SetupCheck } from './SetupCheck'

afterEach(cleanup)

test.each([
  ['waiting', 'Waiting'],
  ['running', 'Checking'],
  ['passed', 'Passed'],
  ['failed', 'Failed'],
] as const)('shows the %s status as a word', (status, word) => {
  render(<SetupCheck title="Graphics card" status={status} detail="RTX 4070 · 12 GB" />)

  expect(screen.getByText(word)).toBeDefined()
})

test('shows the fix and action only on failure and calls the action', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  const { rerender } = render(<SetupCheck title="Audio engine" status="passed" detail="Ready" fix="Install the audio engine." action={{ label: 'Check again', onClick }} />)

  expect(screen.queryByText('Install the audio engine.')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull()

  rerender(<SetupCheck title="Audio engine" status="failed" detail="Unavailable" fix="Install the audio engine." action={{ label: 'Check again', onClick }} />)
  expect(screen.getByText('Install the audio engine.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Check again' }))
  expect(onClick).toHaveBeenCalledOnce()
})
