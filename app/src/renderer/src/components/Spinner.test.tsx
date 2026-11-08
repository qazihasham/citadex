// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Spinner } from './Spinner'

test('announces the activity using its label', () => {
  render(<Spinner label="Generating" />)
  expect(screen.getByRole('img', { name: 'Generating' })).toBeDefined()
})
