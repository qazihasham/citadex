import { expect, test } from 'vitest'
import { displayQuote, findQuote, normalizeQuote } from '../../../shared/quote-matching'

test('quote matching tolerates pdfium line-break hyphens from a golden claim', () => {
  const quote = 'These methods typically require extensive preprocessing and feature extraction steps'
  const pageText = 'These methods typically require extensive pre\uFFFE\nprocessing and feature extraction steps, which involve converting raw sensor data.'

  expect(findQuote(pageText, quote)).toEqual({ start: 0, end: pageText.indexOf(',') })
})

test('quote matching collapses whitespace and soft or line-break hyphens', () => {
  const quote = 'Traditional machine learning techniques have been employed extensively for HAR, leveraging algorithms such as support vector machines'
  const pageText = ' Traditional  machine learning techniques have been employed extensively for HAR, leveraging algorithms such as support vector ma\u00AD\nchines (SVM), decision trees. '

  expect(findQuote(pageText, quote)).not.toBeNull()
  expect(findQuote(`Before ${pageText}`, quote)?.start).toBeGreaterThan(0)
})

test('the shared normaliser provides the same extracted text for grounding', () => {
  expect(normalizeQuote('  pre\uFFFE\nprocessing  methods ')).toBe('preprocessing methods')
})

test('pdfium line-break hyphens also match hyphens that belong to the word', () => {
  const text = 'The 1D\uFFFE\nCNN was evaluated.'
  expect(findQuote(text, '1D-CNN')).toEqual({ start: 4, end: text.indexOf(' was') })
})

test('a quote made only of extraction markers cannot match a Passage', () => {
  expect(findQuote('A passage.', '\uFFFE\n')).toBeNull()
})

test('a quote shown to the model keeps the hyphens inside words but not line-break hyphens', () => {
  expect(displayQuote('Zero-shot and self-consistency stay,  but pre\uFFFE\nprocessing and tar-\nget do not')).toBe('Zero-shot and self-consistency stay, but preprocessing and target do not')
  expect(normalizeQuote('Zero-shot')).toBe('Zeroshot')
})
