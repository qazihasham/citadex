import { describe, expect, it } from 'vitest'
import { cn } from './utils'

describe('cn', () => {
  it('combines conditional classes and keeps the last conflicting utility', () => {
    expect(cn('bg-surface-1 p-4', { hidden: false }, 'bg-surface-2 p-6')).toBe('bg-surface-2 p-6')
  })
})
