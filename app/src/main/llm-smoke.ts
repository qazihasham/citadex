import type { Engine, EngineScheduler } from './engine-scheduler'
import type { LlamaServer } from './llama-server'

export async function runLlmSmoke(
  scheduler: EngineScheduler,
  chat: Engine & Pick<LlamaServer, 'chat'>,
  embedding: Engine & Pick<LlamaServer, 'embed'>,
  log: (line: string) => void = console.log,
): Promise<void> {
  const started = performance.now()
  const elapsed = (since: number): number => Math.round(performance.now() - since)
  try {
    const chatStarted = performance.now()
    let chatReady = chatStarted
    const completion = await scheduler.run({ engine: chat, execute: async (engine, progress) => {
      chatReady = performance.now()
      progress('Requesting short completion')
      return engine.chat({ messages: [{ role: 'user', content: 'Reply with just the word ready.' }], max_tokens: 16, temperature: 0 })
    } })
    log(JSON.stringify({ stage: 'chat', loadMs: Math.round(chatReady - chatStarted), requestMs: elapsed(chatReady),
      text: completion.responseText, generationTokensPerSecond: completion.generationTokensPerSecond }))

    const embeddingStarted = performance.now()
    let embeddingReady = embeddingStarted
    const vectors = await scheduler.run({ engine: embedding, execute: async (engine, progress) => {
      embeddingReady = performance.now()
      progress('Requesting CPU embedding')
      return engine.embed(['What is Citadex Notebook?'], 'query')
    } })
    log(JSON.stringify({ stage: 'embedding', loadMs: Math.round(embeddingReady - embeddingStarted),
      requestMs: elapsed(embeddingReady), dimensions: vectors[0].length }))
  } finally {
    const stopping = performance.now()
    await scheduler.stop()
    log(JSON.stringify({ stage: 'stopped', stopMs: elapsed(stopping), totalMs: elapsed(started) }))
  }
}
