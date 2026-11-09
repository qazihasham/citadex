// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { SourceViewer } from './SourceViewer'
import { renderWithTooltipProvider } from './test-utils'

afterEach(cleanup)

test('text view groups blocks by location and marks the matching quote', () => {
  renderWithTooltipProvider(<SourceViewer title="Wearable sensors" kind="text" onBack={() => {}} blocks={[
    { location: 'Page 1', text: 'We also identify key challenges, including data quality, computational requirements, interpretability, and privacy concerns.' },
    { location: 'Page 2', text: 'Common types of wearable sensors include accelerometers, gyroscopes and heart rate monitors.' },
  ]} page={1} quote="We also identify key challenges, including data quality, computational requirements, interpretability, and privacy concerns." />)

  expect(screen.getByRole('heading', { name: 'Page 1' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Page 2' })).toBeTruthy()
  expect(screen.getByLabelText('Cited passage').textContent).toContain('We also identify key challenges')
})

test('text view keeps an unmatched citation quote visible in an alert', () => {
  renderWithTooltipProvider(<SourceViewer title="Wearable sensors" kind="text" onBack={() => {}} blocks={[{ location: 'Page 1', text: 'The page has different text.' }]} quote="A quoted passage from the citation." />)

  expect(screen.getByRole('alert').textContent).toContain('A quoted passage from the citation.')
})

test('text Sources without locations show passages without a location heading', () => {
  renderWithTooltipProvider(<SourceViewer title="Notes" kind="text" onBack={() => {}} blocks={[{ location: '', text: 'Text from a DOCX Source.' }]} />)

  expect(screen.getByText('Text from a DOCX Source.')).toBeTruthy()
  expect(screen.getByRole('region', { name: 'Notes' }).querySelector('h2')).toBeNull()
})

test('the PDF header gives Back and the title their own row above page and zoom controls', () => {
  renderWithTooltipProvider(<SourceViewer title="Large language models for research" kind="pdf" onBack={() => {}} />)

  const titleRow = screen.getByRole('heading', { name: 'Large language models for research' }).parentElement!
  expect(within(titleRow).getByRole('button', { name: 'Back to chat' })).toBeTruthy()
  expect(within(titleRow).queryByRole('toolbar', { name: 'Source viewer' })).toBeNull()
  const toolbar = screen.getByRole('toolbar', { name: 'Source viewer' })
  expect(toolbar.parentElement).toBe(titleRow.parentElement)
  expect(within(toolbar).getByRole('button', { name: 'Next page' })).toBeTruthy()
  expect(within(toolbar).getByRole('button', { name: 'Zoom in' })).toBeTruthy()
})
