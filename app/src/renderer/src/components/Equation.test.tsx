// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { Equation, MathText } from './Equation'

afterEach(cleanup)

test('MathText keeps prose and both inline delimiters in one text flow inside a column', () => {
  const { container } = render(<div className="flex flex-col"><MathText text={'Plain Source text with $E = mc^2$ and \\(a+b\\).'} /></div>)
  const column = container.firstElementChild!
  expect(column.childNodes).toHaveLength(1)
  const flow = column.firstElementChild!
  expect(flow.tagName).toBe('SPAN')
  expect([...flow.childNodes].map(node => node.nodeType === Node.TEXT_NODE ? node.textContent : node.nodeName)).toEqual([
    'Plain Source text with ', 'SPAN', ' and ', 'SPAN', '.',
  ])
  expect(flow.querySelectorAll('math')).toHaveLength(2)
  expect(flow.querySelector('div, p, math[display="block"]')).toBeNull()
})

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

test('MathText keeps prose and typesets inline, block, enrichment, and escaped-delimiter maths', () => {
  const { container } = render(<><MathText text={'Plain text $x^2$ and \\(y^2\\).\n\n$$z^2$$'} /><MathText text={'Equation (page 4): \\frac{a}{b}'} /></>)
  expect(container.querySelectorAll('math')).toHaveLength(4)
  expect(container.textContent).toContain('Plain text')
  expect(container.textContent).toContain('Equation (page 4):')
  expect(container.querySelector('math[display="block"]')).toBeTruthy()
})

test('MathText leaves a lone dollar sign plain and shows malformed LaTeX accessibly', async () => {
  const { container } = render(<><MathText text="Cost is $5." /><MathText text={'$\\notACommand{$'} /></>)
  expect(container.textContent).toContain('Cost is $5.')
  await userEvent.setup().tab()
  expect(await screen.findByRole('tooltip')).toBeTruthy()
})
