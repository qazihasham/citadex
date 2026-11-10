import { join } from 'node:path'
import { createChat } from './chat'
import { openDatabase } from './database'
import { EngineScheduler } from './engine-scheduler'
import { LlamaServer, readLlamaPaths } from './llama-server'
import { createRetriever } from './retrieval'
import { createSettings } from './settings'
import { createWorkspace } from './workspace'

export async function runDevChat(arguments_: string[]): Promise<void> {
  const [notebookId, question] = arguments_
  if (arguments_.length !== 2 || !notebookId?.trim() || !question?.trim()) throw new Error('Usage: npm run chat:dev -- <notebookId> "<question>"')
  const userData = process.env.APPDATA
  if (!userData && !process.env.CITADEX_DATABASE_PATH) throw new Error('APPDATA or CITADEX_DATABASE_PATH must identify the app database')
  const database = openDatabase(process.env.CITADEX_DATABASE_PATH ?? join(userData!, 'citadex-notebook', 'citadex.db'))
  const scheduler = new EngineScheduler()
  try {
    const paths = readLlamaPaths(createSettings(database))
    const embeddingEngine = new LlamaServer({ id: 'embedding', mode: 'embedding', executablePath: paths.executablePath, modelPath: paths.embeddingModelPath })
    const engine = new LlamaServer({ id: 'chat', mode: 'chat', executablePath: paths.executablePath, modelPath: paths.chatModelPath, mmprojPath: paths.mmprojPath })
    const retriever = createRetriever(database, { embed: (texts, kind) => scheduler.run({ engine: embeddingEngine, execute: model => model.embed(texts, kind) }) })
    const workspace = createWorkspace(database)
    const conversation = workspace.createChat(notebookId)
    console.log(`Chat: ${conversation.id}`)
    const started = performance.now()
    let previous = started
    const chat = createChat(database, {
      workspace, scheduler, engine, retrieve: request => retriever.retrieve(request),
      onProgress: event => {
        const now = performance.now()
        console.log(`${event.type}${event.type === 'checking' ? ` ${event.count} claims` : ''}: ${((now - started) / 1000).toFixed(2)}s elapsed (+${((now - previous) / 1000).toFixed(2)}s)${'message' in event ? ` · ${event.message}` : ''}`)
        previous = now
      },
    })
    const answer = await chat.ask(conversation.id, question)
    for (const unit of answer.units) {
      console.log(unit.text)
      for (const citation of unit.citations) {
        console.log(`  ${citation.sourceTitle} · ${citation.location.type} ${citation.location.number} · ${JSON.stringify(citation.quote)}`)
      }
    }
    console.log(`Cuts (${answer.cutUnits.length})`)
    for (const unit of answer.cutUnits) console.log(`  ${unit.text}`)
  } finally {
    try { await scheduler.stop() } finally { database.close() }
  }
}
