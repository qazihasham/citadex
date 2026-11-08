import { DatabaseSync } from 'node:sqlite'

const migrations = [
  'CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)',
]

export interface AppDatabase {
  get(sql: string, ...parameters: (string | number | null)[]): Record<string, unknown> | undefined
  run(sql: string, ...parameters: (string | number | null)[]): void
  close(): void
}

export function openDatabase(path: string): AppDatabase {
  const database = new DatabaseSync(path)

  try {
    database.exec('PRAGMA foreign_keys = ON')
    database.exec('PRAGMA journal_mode = WAL')
    const version = database.prepare('PRAGMA user_version').get()!.user_version as number
    for (let index = version; index < migrations.length; index++) {
      database.exec('BEGIN')
      try {
        database.exec(migrations[index])
        database.exec(`PRAGMA user_version = ${index + 1}`)
        database.exec('COMMIT')
      } catch (error) {
        database.exec('ROLLBACK')
        throw error
      }
    }
  } catch (error) {
    database.close()
    throw error
  }

  return {
    get: (sql, ...parameters) => database.prepare(sql).get(...parameters),
    run: (sql, ...parameters) => { database.prepare(sql).run(...parameters) },
    close: () => database.close(),
  }
}
