import { expect, test, vi } from 'vitest'
import { readGpuMemoryMiB } from './gpu-memory'

test('GPU memory reader parses the first GPU line in MiB', async () => {
  const run = vi.fn(async () => ({ stdout: '12282\n8192\n' }))
  expect(await readGpuMemoryMiB(run)).toBe(12282)
  expect(run).toHaveBeenCalledWith('nvidia-smi', ['--query-gpu=memory.total', '--format=csv,noheader,nounits'], { timeout: 5000, windowsHide: true })
})

test('GPU memory reader returns null for empty, malformed, failed or timed out reads', async () => {
  expect(await readGpuMemoryMiB(async () => ({ stdout: '' }))).toBeNull()
  expect(await readGpuMemoryMiB(async () => ({ stdout: 'not a number\n12282' }))).toBeNull()
  expect(await readGpuMemoryMiB(async () => { throw new Error('nvidia-smi failed') })).toBeNull()
  expect(await readGpuMemoryMiB(async () => { throw new Error('Command timed out') })).toBeNull()
})
