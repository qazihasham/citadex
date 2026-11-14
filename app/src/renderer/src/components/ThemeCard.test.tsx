// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { ThemeCard } from './ThemeCard'
import type { ThemeSnapshot } from '../../../shared/artifact-themes'
import { TooltipProvider } from './ui/tooltip'

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(document, 'fonts')
})

const theme = (overrides: Partial<ThemeSnapshot> = {}): ThemeSnapshot => ({
  id: 'paper', name: 'Paper', tokens: {}, illustrationStyle: 'vector', illustrationPalette: '',
  ...overrides,
})

it('labels a default built-in theme and only offers actions that apply to it', async () => {
  render(<TooltipProvider><ThemeCard theme={{ ...theme(), builtIn: true, edited: false, isDefault: true }} illustrationStyleName="Vector" onOpen={() => {}} onAction={() => {}} /></TooltipProvider>)
  expect(screen.getByRole('article', { name: 'Paper' })).toBeTruthy()
  expect(screen.getByText('Default')).toBeTruthy()
  expect(screen.getByText('Built in · Vector', { exact: true }).textContent).toBe('Built in · Vector')
  fireEvent.click(screen.getByRole('button', { name: 'More options for Paper' }))
  const menu = await screen.findByRole('menu')
  expect(within(menu).getByText('Edit')).toBeTruthy()
  expect(within(menu).queryByText('Set as default')).toBeNull()
  expect(within(menu).getByText('Duplicate')).toBeTruthy()
  expect(within(menu).queryByText('Rename')).toBeNull()
  expect(within(menu).queryByText('Delete')).toBeNull()
  expect(within(menu).queryByText('Restore default')).toBeNull()
})

it('offers restore for an edited built-in theme', async () => {
  render(<TooltipProvider><ThemeCard theme={{ ...theme(), edited: true, builtIn: true, isDefault: false }} illustrationStyleName="Vector" onOpen={() => {}} onAction={() => {}} /></TooltipProvider>)
  expect(screen.getByText('Built in · Edited · Vector', { exact: true }).textContent).toBe('Built in · Edited · Vector')
  fireEvent.click(screen.getByRole('button', { name: 'More options for Paper' }))
  const menu = await screen.findByRole('menu')
  for (const label of ['Edit', 'Set as default', 'Duplicate', 'Restore default']) expect(within(menu).getByText(label)).toBeTruthy()
  expect(within(menu).queryByText('Rename')).toBeNull()
  expect(within(menu).queryByText('Delete')).toBeNull()
})

it('offers rename and delete for a user theme', async () => {
  render(<TooltipProvider><ThemeCard theme={{ ...theme({ id: 'my-theme', name: 'My theme' }), builtIn: false, edited: false, isDefault: false }} illustrationStyleName="Vector" onOpen={() => {}} onAction={() => {}} /></TooltipProvider>)
  expect(screen.getByText('Your theme · Vector', { exact: true }).textContent).toBe('Your theme · Vector')
  fireEvent.click(screen.getByRole('button', { name: 'More options for My theme' }))
  const menu = await screen.findByRole('menu')
  for (const label of ['Edit', 'Set as default', 'Duplicate', 'Rename', 'Delete']) expect(within(menu).getByText(label)).toBeTruthy()
  expect(within(menu).queryByText('Restore default')).toBeNull()
})

it('skips loading a font when its theme tokens are incomplete', () => {
  const load = vi.fn().mockResolvedValue([])
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load, ready: Promise.resolve() } })
  render(<TooltipProvider><ThemeCard theme={{ ...theme({ tokens: { 'at-weight-title': '700', 'at-text-title': '72px' } }), builtIn: true, edited: false, isDefault: false }} illustrationStyleName="Vector" onOpen={() => {}} onAction={() => {}} /></TooltipProvider>)
  expect(load).not.toHaveBeenCalled()
})

