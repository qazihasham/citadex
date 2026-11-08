// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { App } from './App'

afterEach(cleanup)

test('shows Citadex Notebook as the page title', () => {
  render(<App />)

  const title = screen.getByRole('heading', { level: 1, name: 'Citadex Notebook' })
  expect(title.classList.contains('cx-text-page-title')).toBe(true)
})
