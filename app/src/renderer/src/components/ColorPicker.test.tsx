// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ColorPicker } from './ColorPicker'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'

afterEach(cleanup)

test('opens on the selected Project hue and offers exactly ten hues', async () => {
  const user = userEvent.setup()
  render(<ColorPicker value="project-ocean" label="Project colour" onChange={() => {}} />)

  await user.keyboard('{Tab}')
  await user.keyboard('{Enter}')

  const group = screen.getByRole('radiogroup', { name: 'Project colour' })
  const swatches = screen.getAllByRole('radio')
  expect(group).toBeTruthy()
  expect(swatches).toHaveLength(10)
  expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Ocean' }))
})

test('choosing a hue reports its token and returns focus to the trigger', async () => {
  const onChange = vi.fn()
  const user = userEvent.setup()
  render(<ColorPicker value="project-ocean" label="Project colour" onChange={onChange} />)
  const trigger = screen.getByRole('button', { name: 'Project colour: Ocean. Change' })

  await user.click(trigger)
  await user.click(screen.getByRole('radio', { name: 'Ruby' }))

  expect(onChange).toHaveBeenCalledWith('project-ruby')
  expect(document.activeElement).toBe(trigger)
})

test('chooses a Project hue from inside an open Dialog', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<Dialog open><DialogContent><DialogTitle>New project</DialogTitle><ColorPicker value="project-ocean" label="Project colour" onChange={onChange} /></DialogContent></Dialog>)

  await user.click(screen.getByRole('button', { name: 'Project colour: Ocean. Change' }))
  await user.click(screen.getByRole('radio', { name: 'Ruby' }))

  expect(onChange).toHaveBeenCalledWith('project-ruby')
  expect(screen.getByRole('dialog')).toBeTruthy()
})

test('Escape closes without changing the hue and restores trigger focus', async () => {
  const onChange = vi.fn()
  const user = userEvent.setup()
  render(<ColorPicker value="project-ocean" label="Project colour" onChange={onChange} />)
  const trigger = screen.getByRole('button', { name: 'Project colour: Ocean. Change' })

  await user.click(trigger)
  await user.keyboard('{Escape}')

  expect(screen.queryByRole('radiogroup')).toBeNull()
  expect(onChange).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(trigger)
})

test.each([
  { name: 'ArrowRight wraps from the last swatch to the first', value: 'project-cocoa', key: '{ArrowRight}', target: 'Ruby' },
  { name: 'ArrowLeft wraps from the first swatch to the last', value: 'project-ruby', key: '{ArrowLeft}', target: 'Cocoa' },
  { name: 'Home focuses the first swatch', value: 'project-ocean', key: '{Home}', target: 'Ruby' },
  { name: 'End focuses the last swatch', value: 'project-ocean', key: '{End}', target: 'Cocoa' },
] as const)('$name without changing the chosen hue', async ({ value, key, target }) => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<ColorPicker value={value} label="Project colour" onChange={onChange} />)
  await user.click(screen.getByRole('button', { name: /Project colour:/ }))

  await user.keyboard(key)

  expect(document.activeElement).toBe(screen.getByRole('radio', { name: target }))
  expect(onChange).not.toHaveBeenCalled()
})
