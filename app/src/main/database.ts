import { DatabaseSync } from 'node:sqlite'

const migrations = [
  'CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)',
  `CREATE TABLE roles (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    instructions TEXT NOT NULL,
    predefined INTEGER NOT NULL,
    sort_order INTEGER NOT NULL,
    deleted_at TEXT
  );
  INSERT INTO roles (id, name, instructions, predefined, sort_order) VALUES
    ('lead', 'Lead', 'Guide the conversation: introduce the topic, explain the main ideas from the Sources in plain language, and bring the discussion back on track when it drifts.', 1, 0),
    ('curious-co-host', 'Curious co-host', 'Ask the questions a smart listener new to the topic would ask, react naturally, and ask for an example or a simpler explanation when something gets dense.', 1, 1),
    ('skeptic', 'Skeptic', 'Ask how strong the evidence is: sample sizes, methods, limits and what the Sources don''t show. Push back politely, and accept a good answer.', 1, 2),
    ('practitioner', 'Practitioner', 'Connect the ideas to practice: how they could be used, by whom, and what it would take. Keep every suggestion tied to what the Sources actually report.', 1, 3),
    ('connector', 'Connector', 'Link ideas across Sources and to earlier points in the conversation, and say where findings agree, differ or build on each other.', 1, 4),
    ('summariser', 'Summariser', 'At turning points and at the end, recap the key points in a few clear sentences so listeners can follow and remember them.', 1, 5);`,
  `CREATE TABLE default_line_up (
    slot INTEGER PRIMARY KEY CHECK (slot BETWEEN 1 AND 4),
    voice_id TEXT NOT NULL,
    role_id TEXT NOT NULL REFERENCES roles(id)
  );
  INSERT INTO default_line_up (slot, voice_id, role_id) VALUES
    (1, 'theo', 'lead'),
    (2, 'maya', 'curious-co-host'),
    (3, 'ethan', 'skeptic'),
    (4, 'isla', 'practitioner');
  INSERT INTO settings (key, value) VALUES ('defaultLineUp.hostCount', '2');`,
  `CREATE TABLE notebooks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    project_id TEXT,
    created TEXT NOT NULL,
    last_opened TEXT,
    last_activity TEXT NOT NULL
  );`,
  `CREATE TABLE projects (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    created TEXT NOT NULL
  );
  ALTER TABLE notebooks RENAME TO notebooks_old;
  CREATE TABLE notebooks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    created TEXT NOT NULL,
    last_opened TEXT,
    last_activity TEXT NOT NULL,
    deleted_at TEXT
  );
  INSERT INTO notebooks (id, title, project_id, created, last_opened, last_activity)
    SELECT id, title, project_id, created, last_opened, last_activity FROM notebooks_old;
  DROP TABLE notebooks_old;`,
  'CREATE INDEX notebooks_deleted_at_idx ON notebooks(deleted_at) WHERE deleted_at IS NOT NULL',
  `CREATE TABLE trash_items (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    deleted_at TEXT NOT NULL,
    parent_notebook_id TEXT
  );
  CREATE INDEX trash_items_deleted_at_idx ON trash_items(deleted_at);`,
  `CREATE TABLE chats (
    id TEXT PRIMARY KEY NOT NULL,
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    created TEXT NOT NULL,
    last_activity TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX chats_notebook_id_idx ON chats(notebook_id, deleted_at, last_activity DESC);
  CREATE TABLE chat_sources (
    chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL,
    PRIMARY KEY (chat_id, source_id)
  );`,
]

export interface AppDatabase {
  all(sql: string, ...parameters: (string | number | null)[]): Record<string, unknown>[]
  get(sql: string, ...parameters: (string | number | null)[]): Record<string, unknown> | undefined
  run(sql: string, ...parameters: (string | number | null)[]): void
  transaction<T>(fn: () => T): T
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
    all: (sql, ...parameters) => database.prepare(sql).all(...parameters),
    get: (sql, ...parameters) => database.prepare(sql).get(...parameters),
    run: (sql, ...parameters) => { database.prepare(sql).run(...parameters) },
    transaction: (fn) => {
      database.exec('BEGIN')
      try {
        const result = fn()
        database.exec('COMMIT')
        return result
      } catch (error) {
        database.exec('ROLLBACK')
        throw error
      }
    },
    close: () => database.close(),
  }
}
