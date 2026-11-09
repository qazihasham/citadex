// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { Alert } from './Alert'
import { Skeleton } from './Skeleton'

afterEach(cleanup)

test('danger alerts announce their title and explanation immediately', () => {
  render(<Alert tone="danger" title="PDF unreadable">Choose another Source to continue.</Alert>)

  expect(screen.getByRole('alert').textContent).toContain('PDF unreadable')
  expect(screen.getByText('Choose another Source to continue.')).toBeTruthy()
})

test('skeleton exposes a loading label and keeps its caller shape', () => {
  render(<Skeleton aria-label="Loading PDF page" className="pdf-page-placeholder w-full" />)

  expect(screen.getByRole('status', { name: 'Loading PDF page' }).className).toContain('pdf-page-placeholder')
})
