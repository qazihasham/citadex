import { expect, test } from 'vitest'
import { EngineScheduler, type Engine } from './engine-scheduler'
import { runLlmSmoke } from './llm-smoke'

function fakeEngine(id: string, device: 'cpu' | 'gpu'): Engine {
  let running = false
  return {
    id, device, isRunning: () => running,
    start: async () => { running = true }, stop: async () => { running = false },
  }
}

test('smoke runs a short completion and one CPU embedding through the scheduler, prints timings and stops both', async () => {
  const scheduler = new EngineScheduler()
  const lines: string[] = []
  const chat = {
    ...fakeEngine('llm', 'gpu'),
    chat: async (request: { max_tokens?: number }) => {
      expect(chat.isRunning()).toBe(true)
      expect(request.max_tokens).toBe(16)
      return { responseText: 'ready', reasoningChars: 0, promptTokens: 8, predictedTokens: 1, promptTokensPerSecond: 100, generationTokensPerSecond: 20 }
    },
  }
  const embedding = {
    ...fakeEngine('embedding', 'cpu'),
    embed: async (texts: string[], kind: string) => {
      expect(chat.isRunning()).toBe(true)
      expect(embedding.isRunning()).toBe(true)
      expect(texts).toHaveLength(1)
      expect(kind).toBe('query')
      return [[0.125, -0.5, 0.25]]
    },
  }
  await runLlmSmoke(scheduler, chat, embedding, (line) => lines.push(line))
  expect(lines.map((line) => JSON.parse(line))).toEqual([
    expect.objectContaining({ stage: 'chat', text: 'ready', loadMs: expect.any(Number), requestMs: expect.any(Number) }),
    expect.objectContaining({ stage: 'embedding', dimensions: 3, loadMs: expect.any(Number), requestMs: expect.any(Number) }),
    expect.objectContaining({ stage: 'stopped', stopMs: expect.any(Number), totalMs: expect.any(Number) }),
  ])
  expect([chat.isRunning(), embedding.isRunning()]).toEqual([false, false])
})
