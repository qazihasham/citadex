import { expect, test, vi } from 'vitest'
import { demoJobType } from './jobs-demo'
import type { StageContext } from './jobs'

test('the dev demo has three five-second stages that report progress and produce JSON', async () => {
  vi.useFakeTimers()
  try {
    expect(demoJobType.type).toBe('demo')
    expect(demoJobType.stages).toHaveLength(3)
    const controller = new AbortController()
    const progress = vi.fn()
    const ctx: StageContext = { jobId: 'job', notebookId: 'notebook', input: { subject: 'Research' }, outputPaths: [], workDirectory: '', signal: controller.signal, reportProgress: progress, runEngine: vi.fn(), piece: vi.fn() }
    for (const stage of demoJobType.stages) {
      let finished = false
      const result = stage.run(ctx).then(value => { finished = true; return value })
      await vi.advanceTimersByTimeAsync(4999)
      expect(finished).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      expect(await result).toEqual({ json: { stage: stage.name, input: ctx.input } })
      expect(progress).toHaveBeenLastCalledWith(1)
    }
  } finally { vi.useRealTimers() }
})

test('the dev demo stops its timer when cancelled', async () => {
  vi.useFakeTimers()
  try {
    const controller = new AbortController()
    const result = demoJobType.stages[0].run({ jobId: 'job', notebookId: 'notebook', input: {}, outputPaths: [], workDirectory: '', signal: controller.signal, reportProgress: vi.fn(), runEngine: vi.fn(), piece: vi.fn() })
    const cancelled = expect(result).rejects.toThrow('Cancelled')
    controller.abort(new Error('Cancelled'))
    await cancelled
    expect(vi.getTimerCount()).toBe(0)
  } finally { vi.useRealTimers() }
})
