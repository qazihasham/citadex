// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { Equation } from './Equation'

afterEach(cleanup)

test('renders inline and block maths with accessible MathML', () => {
  const { container } = render(<><Equation latex="x^2" display="inline" /><Equation latex={'\\frac{a}{b}'} display="block" /></>)
  expect(container.querySelectorAll('math')).toHaveLength(2)
  expect(container.querySelector('math[display="block"]')).toBeTruthy()
  expect(container.querySelector('annotation')?.textContent).toBe('x^2')
  expect(container.querySelector('.overflow-x-auto')?.classList.contains('overflow-y-hidden')).toBe(true)
})

test('invalid LaTeX stays readable and explains the fallback on focus', async () => {
  render(<Equation latex={'\\notACommand{'} display="inline" />)
  const fallback = screen.getByText('\\notACommand{')
  await userEvent.setup().tab()
  expect(document.activeElement).toBe(fallback)
  expect(await screen.findByRole('tooltip')).toBeTruthy()
  expect(screen.getByRole('tooltip').textContent).toBe("Couldn't render this equation")
})
