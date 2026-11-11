import { openDatabase } from './database'
import { EngineScheduler } from './engine-scheduler'
import { createGroundingLlm, parseGroundingEvalArgs, runGroundingEvalCommand } from './grounding-eval'
import { LlamaServer, readLlamaPaths } from './llama-server'
import { createSettings } from './settings'

async function main(): Promise<void> {
  const parsed = parseGroundingEvalArgs(process.argv.slice(2))
  const database = openDatabase(':memory:')
  let paths
  try {
    paths = readLlamaPaths(createSettings(database))
  } finally {
    database.close()
  }
  const scheduler = new EngineScheduler()
  const engine = new LlamaServer({ id: `grounding-${parsed.model}`, mode: 'chat', executablePath: paths.executablePath, modelPath: paths.chatModelPath })
  try {
    const { paths: output } = await runGroundingEvalCommand(process.argv.slice(2), {
      llm: createGroundingLlm(scheduler, engine, parsed.prompt),
    })
    console.log(`Wrote ${output.jsonPath}`)
    console.log(`Wrote ${output.markdownPath}`)
  } finally {
    await scheduler.stop()
  }
}

void main().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
