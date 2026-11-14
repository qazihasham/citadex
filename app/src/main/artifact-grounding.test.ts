import { expect, test } from 'vitest'
import { checkArtifactUnits } from './artifact-grounding'
import { EngineScheduler } from './engine-scheduler'
import type { Unit } from './grounding'

test('shared Artifact grounding cuts a claim without evidence and retains the Verification report', async () => {
  const scheduler = new EngineScheduler()
  const engine = {
    id: 'fake', device: 'gpu' as const, isRunning: () => true, start: async () => {}, stop: async () => {},
    countChatTokens: async () => 100,
    chat: async () => ({ json: { claims: [{ claim: 'Unsupported.', status: 'not stated' }], reason: 'No evidence.' },
      responseText: 'Unsupported.', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null }),
  }
  const unit: Unit = { id: 'cut', kind: 'factual', text: 'Unsupported.', citations: [] }
  const result = await checkArtifactUnits(engine, {
    jobId: 'job', notebookId: 'notebook', input: {}, outputPaths: [], workDirectory: '',
    signal: new AbortController().signal, reportProgress: () => {}, piece: async () => { throw new Error('No pieces') },
    runEngine: work => scheduler.run(work),
  }, [unit], { artifactName: 'Slides', step: 'Checking claims' })
  expect(result.units).toEqual([])
  expect(result.report).toMatchObject({ cuts: ['cut'], units: [{ original: unit, outcome: 'cut', attempts: [{}, {}, {}], repairs: [{}, {}] }] })
})
