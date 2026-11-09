import { openDatabase } from './database'
import { createSettings } from './settings'
import { EngineScheduler } from './engine-scheduler'
import { LlamaServer, readLlamaPaths } from './llama-server'
import { runLlmSmoke } from './llm-smoke'

async function main(): Promise<void> {
  // An optional database argument reads the same path settings as the app.
  // With no argument, an in-memory database uses the single set of M0 defaults.
  const database = openDatabase(process.argv[2] ?? ':memory:')
  let paths
  try {
    paths = readLlamaPaths(createSettings(database))
  } finally {
    database.close()
  }
  const scheduler = new EngineScheduler()
  const chat = new LlamaServer({ id: 'llm', mode: 'chat', executablePath: paths.executablePath, modelPath: paths.chatModelPath })
  const embedding = new LlamaServer({ id: 'embedding', mode: 'embedding', executablePath: paths.executablePath, modelPath: paths.embeddingModelPath })
  await runLlmSmoke(scheduler, chat, embedding)
}

void main().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
