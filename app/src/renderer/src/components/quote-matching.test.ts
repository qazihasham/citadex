import { expect, test } from 'vitest'
import { findQuote } from './quote-matching'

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
