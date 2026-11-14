// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ColorField } from './ColorField'

afterEach(cleanup)

test('normalises valid short and long hex values on blur and Enter', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  const { rerender } = render(<ColorField label="Background" value="#FFFFFF" onChange={onChange} />)
  const input = screen.getByRole('textbox', { name: 'Background' })

  await user.clear(input)
  await user.type(input, '1f2430')
  await user.tab()
  expect(onChange).toHaveBeenLastCalledWith('#1F2430')

  onChange.mockClear()
  rerender(<ColorField label="Background" value="#FFFFFF" onChange={onChange} />)
  await user.clear(input)
  await user.type(input, '#abc')
  await user.keyboard('{Enter}')
  expect(onChange).toHaveBeenLastCalledWith('#AABBCC')

  onChange.mockClear()
  rerender(<ColorField label="Background" value="#FFFFFF" onChange={onChange} />)
  await user.clear(input)
  await user.type(input, '#1F2430')
  await user.tab()
  expect(onChange).toHaveBeenLastCalledWith('#1F2430')
})

test('rejects invalid input and leaves the last valid swatch value unchanged', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<ColorField label="Background" value="#1F2430" onChange={onChange} />)
  const input = screen.getByRole('textbox', { name: 'Background' })

  for (const invalid of ['#12345', 'blue']) {
    await user.clear(input)
    await user.type(input, invalid)
    await user.tab()
    expect(screen.getByText('Enter a colour like #1F2430')).toBeDefined()
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Choose Background colour' }).getAttribute('style')).toContain('rgb(31, 36, 48)')
  }
})

test('the swatch opens the native colour input and commits its selection', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<ColorField label="Accent" value="#1F2430" onChange={onChange} />)
  const chooser = document.querySelector('input[type="color"]') as HTMLInputElement
  const click = vi.spyOn(chooser, 'click')

  await user.click(screen.getByRole('button', { name: 'Choose Accent colour' }))
  expect(click).toHaveBeenCalledOnce()
  fireEvent.change(chooser, { target: { value: '#aabbcc' } })
  expect(onChange).toHaveBeenLastCalledWith('#AABBCC')
})

test('connects labels, hints and parent errors to the field and supports disabled state', () => {
  const { rerender } = render(<ColorField label="Ink" hint="Used for text." value="#000000" onChange={() => {}} />)
  let input = screen.getByRole('textbox', { name: 'Ink' })
  expect(input.getAttribute('aria-invalid')).toBeNull()
  expect(input.getAttribute('aria-describedby')).toContain('hint')
  input.focus()
  expect(input.parentElement?.className).toContain('focus-within:border-accent')
  expect(screen.getByRole('button', { name: 'Choose Ink colour' }).className).toContain('focus-visible:focus-ring')

  rerender(<ColorField label="Ink" value="#000000" onChange={() => {}} error="Ink needs more contrast with the background." />)
  input = screen.getByRole('textbox', { name: 'Ink' })
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(input.getAttribute('aria-describedby')).toContain('error')
  expect(input.parentElement?.className).toContain('focus-within:aria-invalid:border-danger')
  expect(screen.getByText('Ink needs more contrast with the background.')).toBeDefined()

  rerender(<ColorField label="Ink" value="#000000" onChange={() => {}} disabled />)
  expect(screen.getByRole('textbox', { name: 'Ink' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('button', { name: 'Choose Ink colour' }).hasAttribute('disabled')).toBe(true)
})
