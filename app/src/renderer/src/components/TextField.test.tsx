// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { TextField } from './TextField'

afterEach(cleanup)

test('renders a labelled input with a hint and supports uncontrolled typing', async () => {
  const user = userEvent.setup()
  render(<TextField label="Role instructions" hint="Describe how the Host should behave." />)
  const input = screen.getByRole('textbox', { name: 'Role instructions' })
  await user.type(input, 'Ask thoughtful questions')
  expect(input).toHaveProperty('value', 'Ask thoughtful questions')
  expect(input.getAttribute('aria-describedby')).toBeTruthy()
  expect(screen.getByText('Describe how the Host should behave.')).toBeDefined()
  expect(input.className).toContain('field-control')
  expect(screen.getByText('Role instructions').className).toContain('field-label')
  expect(input.className).not.toMatch(/(?:^|\s)(?:min-h-13|text-body|px-4)(?:\s|$)/)
})

test('text fields use a calm accent border on focus while errors keep the danger border', () => {
  const { rerender } = render(<><TextField label="Name" /><TextField label="Notes" multiline /></>)
  for (const field of [screen.getByRole('textbox', { name: 'Name' }), screen.getByRole('textbox', { name: 'Notes' })]) {
    field.focus()
    expect(document.activeElement).toBe(field)
    expect(field.className).not.toContain('focus-ring')
    expect(field.className).toContain('focus-visible:border-accent')
    expect(field.className).toContain('outline-none')
  }

  rerender(<TextField label="Name" error="Enter a name." />)
  const invalidField = screen.getByRole('textbox', { name: 'Name' })
  invalidField.focus()
  expect(document.activeElement).toBe(invalidField)
  expect(invalidField.className).toContain('aria-invalid:border-danger')
  expect(invalidField.className).toContain('focus-visible:aria-invalid:border-danger')
})

test('shows an error with an icon and marks the field invalid', () => {
  render(<TextField label="Notebook name" error="Enter a name for this Notebook." />)
  const input = screen.getByRole('textbox', { name: 'Notebook name' })
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByText('Enter a name for this Notebook.')).toBeDefined()
  expect(screen.getByRole('img', { name: 'Error' })).toBeDefined()
})

test('renders multiline input and accepts a suggestion with Tab only when empty', async () => {
  const user = userEvent.setup()
  const onAcceptSuggestion = vi.fn()
  render(<TextField label="Prompt" multiline placeholder="Explain the main ideas" kbd="Tab" onAcceptSuggestion={onAcceptSuggestion} />)
  const input = screen.getByRole('textbox', { name: 'Prompt' })
  expect(input.tagName).toBe('TEXTAREA')
  await user.tab()
  await user.keyboard('{Tab}')
  expect(onAcceptSuggestion).toHaveBeenCalledWith('Explain the main ideas')
})

test('shows a soft counter and announces only recommendation crossings without blocking typing', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<TextField label="Role instructions" hint="About 300 characters is recommended." recommendedLength={3} defaultValue="ab" />)
  const input = screen.getByRole('textbox', { name: 'Role instructions' })
  const describedBy = input.getAttribute('aria-describedby') ?? ''
  expect(screen.getByText('2 / 3')).toBeDefined()
  expect(describedBy.split(' ')).toHaveLength(2)
  await user.type(input, 'cd')
  expect(input).toHaveProperty('value', 'abcd')
  expect(screen.getByText(/4 \/ 3/)).toBeDefined()
  expect(screen.getAllByText(/Longer than recommended/)).toHaveLength(2)
  expect(input.getAttribute('aria-invalid')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('Longer than recommended')
  await user.type(input, 'e')
  expect(screen.getByRole('status').textContent).toBe('Longer than recommended')

  unmount()
  const controlled = render(<TextField label="Role instructions" recommendedLength={3} value="abcd" onChange={() => undefined} />)
  expect(screen.getByRole('status').textContent).toBe('')
  controlled.rerender(<TextField label="Role instructions" recommendedLength={3} value="abc" onChange={() => undefined} />)
  expect(screen.getByText('3 / 3')).toBeDefined()
  expect(screen.getByRole('status').textContent).toContain('Within recommended length')
})

test('controlled value follows the caller and change events preserve the input interface', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<TextField label="Notebook title" value="Draft" onChange={onChange} />)
  const input = screen.getByRole('textbox', { name: 'Notebook title' })
  await user.type(input, 'x')
  expect(onChange).toHaveBeenCalled()
  expect(input).toHaveProperty('value', 'Draft')
})
