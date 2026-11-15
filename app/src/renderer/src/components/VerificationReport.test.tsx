// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { VerificationReport } from './VerificationReport'
import userEvent from '@testing-library/user-event'

afterEach(cleanup)

test('labels evidence from Your note before its Source title and keeps the report keyboard accessible', async () => {
  const user = userEvent.setup()
  render(<VerificationReport counts={{ units: 2, factual: 2, connective: 0, citations: 2, passed: 0, repaired: 1, cut: 1 }} items={[
    { outcome: 'repaired', text: 'It was 18%.', finalText: 'It was 8%.', reason: 'The quote says 8%.', check: 'deterministic', sourceTitle: 'My synthesis', yourNote: true },
    { outcome: 'cut', text: 'It doubled.', reason: 'The quote does not support this.', check: 'semantic', sourceTitle: 'Published methods' },
  ]} />)
  expect(screen.queryByText('Your note · My synthesis')).toBeNull()
  await user.tab()
  const trigger = screen.getByRole('button', { name: /2 units/ })
  expect(document.activeElement).toBe(trigger)
  await user.keyboard('{Enter}')
  expect(screen.getByText('Your note · My synthesis')).toBeDefined()
  expect(screen.getByText('Published methods')).toBeDefined()
  expect(screen.queryByText('Your note · Published methods')).toBeNull()
  await user.keyboard(' ')
  expect(screen.queryByText('Your note · My synthesis')).toBeNull()
  expect(document.activeElement).toBe(trigger)
})

test('shows report counts and the repaired and cut units with reasons', () => {
  render(<VerificationReport counts={{ units: 2, factual: 2, connective: 0, citations: 3, passed: 0, repaired: 1, cut: 1 }} items={[
    { outcome: 'repaired', text: 'It was 18%.', finalText: 'It was 8%.', reason: 'The cited quote says 8%.', check: 'deterministic' },
    { outcome: 'cut', text: 'It doubled.', reason: 'The cited quote does not support this.', check: 'semantic' },
  ]} />)
  expect(screen.getByText('2 units · 2 factual, 2 checked · 1 repaired · 1 cut')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: /2 units/ }))
  expect(screen.getByRole('heading', { name: 'Repaired' })).toBeDefined()
  expect(screen.getByText(/The cited quote says 8%/)).toBeDefined()
  expect(screen.getByText(/The cited quote does not support this/)).toBeDefined()
})

test('shows the non-interactive Not checked state with unit and Citation counts', () => {
  render(<VerificationReport checked={false} counts={{ units: 48, factual: 31, connective: 17, citations: 31, passed: 0, repaired: 0, cut: 0 }} items={[]} />)
  expect(screen.getByText('Not checked · claims were not compared with their Sources · 48 units · 31 factual · 31 citations')).toBeDefined()
  expect(screen.queryByRole('button')).toBeNull()
})
