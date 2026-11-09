import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createDoclingParser } from './docling'
import { openDatabase } from './database'
import { EngineScheduler } from './engine-scheduler'
import { createLibrary } from './library'
import { LlamaServer, readLlamaPaths } from './llama-server'
import { createRetriever } from './retrieval'
import { createSettings } from './settings'
import { createWorkspace } from './workspace'

interface GoldenQuestion { question: string; pages: number[] }
interface GoldenSet { source: string; questions: GoldenQuestion[] }

async function main(): Promise<void> {
  const fixtures = resolve(process.cwd(), '../fixtures/golden')
  const sets = ['bioengineering-13-00120', 'fbioe-13-1659002', 'sensors-24-05045'].map(name =>
    JSON.parse(readFileSync(join(fixtures, `${name}.claims.json`), 'utf8')) as GoldenSet)
  const root = mkdtempSync(join(tmpdir(), 'citadex-retrieval-eval-'))
  const database = openDatabase(join(root, 'citadex.db'))
  const settings = createSettings(database)
  const paths = readLlamaPaths(settings)
  const scheduler = new EngineScheduler()
  const engine = new LlamaServer({ id: 'retrieval-eval-embedding', mode: 'embedding', executablePath: paths.executablePath, modelPath: paths.embeddingModelPath })
  try {
    const workspace = createWorkspace(database)
    const notebook = workspace.create('Retrieval evaluation')
    const retriever = createRetriever(database, { embed: (texts, kind) => scheduler.run({ engine, execute: model => model.embed(texts, kind) }) })
    const library = createLibrary(database, {
      storageRoot: join(root, 'storage'), workspace,
      parser: createDoclingParser(resolve(process.cwd(), '../spikes/parse'), 'C:/Citadex/docling-models'),
      retriever,
    })
    const filePaths = sets.map(set => join(fixtures, set.source))
    const outcomes = await library.import(notebook.id, filePaths)
    const sourceIds = outcomes.map(outcome => outcome.source?.id)
    if (outcomes.length !== 3 || outcomes.some(outcome => outcome.outcome !== 'added' || !outcome.source || outcome.source.state !== 'ready')) {
      throw new Error(`Could not import and index the golden PDFs: ${JSON.stringify(outcomes.map(({ outcome, reason }) => ({ outcome, reason })))}`)
    }
    const selected = sourceIds as string[]
    let matched = 0
    let expectedPageCount = 0
    for (let index = 0; index < sets.length; index++) {
      for (const item of sets[index].questions) {
        const found = await retriever.retrieve({ notebookId: notebook.id, sourceIds: selected, query: item.question, limit: 5 })
        const pages = new Set(found.filter(passage => passage.sourceId === selected[index]).map(passage => passage.location.number))
        matched += item.pages.filter(page => pages.has(page)).length
        expectedPageCount += item.pages.length
      }
    }
    const questionCount = sets.reduce((sum, set) => sum + set.questions.length, 0)
    console.log(`Top-5 expected-page recall: ${matched}/${expectedPageCount} (${(matched / expectedPageCount * 100).toFixed(1)}%); questions: ${questionCount}`)
  } finally {
    await scheduler.stop()
    database.close()
    rmSync(root, { recursive: true, force: true })
  }
}

void main().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
