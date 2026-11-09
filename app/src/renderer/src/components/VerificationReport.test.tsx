// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { VerificationReport } from './VerificationReport'

afterEach(cleanup)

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
