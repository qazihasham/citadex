// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { OutputRow } from './OutputRow'

afterEach(cleanup)

test('failed OutputRow keeps its Badge at text width', () => {
  render(<OutputRow title="Failed overview" meta="Generation stopped" icon="play" color="berry" job={{ state: 'failed' }} />)

  expect(screen.getByText('Failed').className.split(' ')).toContain('self-start')
})
