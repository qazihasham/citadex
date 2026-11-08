// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Citadex } from '../../shared/citadex'
import { App } from './App'

beforeEach(() => {
  vi.stubGlobal('citadex', {
    settings: {
      get: vi.fn(async () => 'From the bridge'),
      set: vi.fn(async () => {}),
    },
  } satisfies Citadex)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('shows Citadex Notebook as the page title', () => {
  render(<App />)

  const title = screen.getByRole('heading', { level: 1, name: 'Citadex Notebook' })
  expect(title.classList.contains('cx-text-page-title')).toBe(true)
})

test('shows the setting value read through window.citadex', async () => {
  render(<App />)

  expect(await screen.findByText('Setting check · From the bridge')).toBeDefined()
})

test('the setting check is absent and does not use the bridge in production', () => {
  vi.stubEnv('DEV', false)
  render(<App />)

  expect(screen.queryByText(/Setting check/)).toBeNull()
  expect(window.citadex.settings.set).not.toHaveBeenCalled()
  expect(window.citadex.settings.get).not.toHaveBeenCalled()
})
