// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { Switch } from './Switch'

afterEach(cleanup)

test('Switch toggles on click and reports the new value', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<Switch onChange={onChange}>Ask about Sources</Switch>)
  const control = screen.getByRole('switch', { name: 'Ask about Sources' })

  expect(control.getAttribute('aria-checked')).toBe('false')
  await user.click(control)
  expect(control.getAttribute('aria-checked')).toBe('true')
  expect(onChange).toHaveBeenCalledWith(true)
})

test('Switch toggles with Space and supports its description and accessible name', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<Switch label="Ask about Sources" description="Find Sources that are not in a Notebook." onChange={onChange} />)
  const control = screen.getByRole('switch', { name: 'Ask about Sources' })

  expect(control.getAttribute('aria-describedby')).toBeTruthy()
  await user.tab()
  await user.keyboard(' ')
  expect(control.getAttribute('aria-checked')).toBe('true')
  expect(onChange).toHaveBeenCalledWith(true)
})

test('Switch can be named with ariaLabel and disabled switches do not toggle', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<><Switch ariaLabel="Enable suggestions" defaultChecked /><Switch ariaLabel="Unavailable" disabled onChange={onChange} /></>)
  const enabled = screen.getByRole('switch', { name: 'Enable suggestions' })
  const disabled = screen.getByRole('switch', { name: 'Unavailable' })

  expect(enabled.getAttribute('aria-checked')).toBe('true')
  expect((disabled as HTMLButtonElement).disabled).toBe(true)
  expect(disabled.className).toContain('disabled:bg-surface-3')
  expect(disabled.className).not.toMatch(/opacity-/)
  expect(disabled.querySelector('[data-slot="switch-thumb"]')).not.toBeNull()
  await user.click(disabled)
  expect(onChange).not.toHaveBeenCalled()
})
