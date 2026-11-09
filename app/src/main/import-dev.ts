import { join } from 'node:path'
import { openDatabase } from './database'
import { createDoclingParser } from './docling'
import { createLibrary } from './library'
import { createSettings } from './settings'
import { createWorkspace } from './workspace'

export async function runDevImport(arguments_: string[]): Promise<void> {
  const [notebookId, ...filePaths] = arguments_
  if (!notebookId || filePaths.length === 0) throw new Error('Usage: npm run import:dev -- <notebookId> <file>…')
  const userData = process.env.APPDATA
  if (!userData && !process.env.CITADEX_DATABASE_PATH) throw new Error('APPDATA or CITADEX_DATABASE_PATH must identify the app database')
  const databasePath = process.env.CITADEX_DATABASE_PATH ?? join(userData!, 'citadex-notebook', 'citadex.db')
  const database = openDatabase(databasePath)
  try {
    const settings = createSettings(database)
    const library = createLibrary(database, {
      storageRoot: settings.get('storage.root') ?? 'D:/Citadex',
      workspace: createWorkspace(database),
      parser: createDoclingParser(join(process.cwd(), '..', 'spikes', 'parse'), 'C:/Citadex/docling-models'),
    })
    const outcomes = await library.import(notebookId, filePaths)
    for (const outcome of outcomes) process.stdout.write(`${JSON.stringify(outcome)}\n`)
  } finally { database.close() }
}
