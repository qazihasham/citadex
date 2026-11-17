import { DatabaseSync } from 'node:sqlite'
import { createRequire } from 'node:module'

const requireModule = createRequire(import.meta.url)
const vectorExtensionPath = requireModule.resolve('sqlite-vec-windows-x64/vec0.dll')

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
  `CREATE TABLE sources (
    id TEXT PRIMARY KEY NOT NULL,
    sha256 TEXT NOT NULL UNIQUE,
    original_filename TEXT NOT NULL,
    stored_path TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('pdf', 'docx', 'pptx', 'xlsx')),
    parser_title TEXT,
    property_title TEXT,
    title TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('queued', 'reading', 'ready', 'failed')),
    error TEXT,
    created TEXT NOT NULL
  );
  CREATE TABLE notebook_sources (
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    PRIMARY KEY (notebook_id, source_id)
  );
  CREATE TABLE passages (
    id TEXT PRIMARY KEY NOT NULL,
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    location_type TEXT NOT NULL CHECK (location_type IN ('page', 'slide', 'sheet', 'document')),
    location_number INTEGER NOT NULL,
    text TEXT NOT NULL
  );
  CREATE INDEX passages_source_id_idx ON passages(source_id);
  CREATE VIRTUAL TABLE passages_fts USING fts5(text, content='passages', content_rowid='rowid');
  CREATE TRIGGER passages_ai AFTER INSERT ON passages BEGIN
    INSERT INTO passages_fts(rowid, text) VALUES (new.rowid, new.text);
  END;
  CREATE TRIGGER passages_ad AFTER DELETE ON passages BEGIN
    INSERT INTO passages_fts(passages_fts, rowid, text) VALUES ('delete', old.rowid, old.text);
  END;
  CREATE TRIGGER passages_au AFTER UPDATE ON passages BEGIN
    INSERT INTO passages_fts(passages_fts, rowid, text) VALUES ('delete', old.rowid, old.text);
    INSERT INTO passages_fts(rowid, text) VALUES (new.rowid, new.text);
  END;
  ALTER TABLE chat_sources RENAME TO chat_sources_old;
  CREATE TABLE chat_sources (
    chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    PRIMARY KEY (chat_id, source_id)
  );
  INSERT INTO chat_sources (chat_id, source_id)
    SELECT old.chat_id, old.source_id FROM chat_sources_old old JOIN sources s ON s.id = old.source_id;
  DROP TABLE chat_sources_old;
  CREATE INDEX chat_sources_source_id_idx ON chat_sources(source_id);`,
  `CREATE VIRTUAL TABLE passage_vectors USING vec0(embedding float[768], +passage_id text, +source_id text);`,
  `CREATE TABLE sources_new (
    id TEXT PRIMARY KEY NOT NULL,
    sha256 TEXT NOT NULL UNIQUE,
    original_filename TEXT NOT NULL,
    stored_path TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('pdf', 'docx', 'pptx', 'xlsx')),
    parser_title TEXT,
    property_title TEXT,
    title TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('queued', 'reading', 'indexing', 'ready', 'failed')),
    error TEXT,
    created TEXT NOT NULL
  );
  INSERT INTO sources_new SELECT id, sha256, original_filename, stored_path, type, parser_title, property_title, title, state, error, created FROM sources;
  DROP TABLE sources;
  ALTER TABLE sources_new RENAME TO sources;`,
  `CREATE TABLE chat_messages (
    id TEXT PRIMARY KEY NOT NULL,
    chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    text TEXT NOT NULL,
    created TEXT NOT NULL,
    report TEXT,
    cut_units TEXT NOT NULL DEFAULT '[]'
  );
  CREATE INDEX chat_messages_chat_id_idx ON chat_messages(chat_id);
  CREATE TABLE answer_units (
    id TEXT PRIMARY KEY NOT NULL,
    message_id TEXT NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('factual', 'connective')),
    text TEXT NOT NULL,
    UNIQUE(message_id, sort_order)
  );
  CREATE TABLE answer_citations (
    unit_id TEXT NOT NULL REFERENCES answer_units(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    source_id TEXT NOT NULL,
    source_title TEXT NOT NULL,
    location_type TEXT NOT NULL CHECK (location_type IN ('page', 'slide', 'sheet', 'document')),
    location_number INTEGER NOT NULL,
    passage_text TEXT NOT NULL,
    quote TEXT NOT NULL,
    PRIMARY KEY(unit_id, sort_order)
  );`,
  'ALTER TABLE sources ADD COLUMN user_title TEXT',
  `CREATE TABLE sources_new (
    id TEXT PRIMARY KEY NOT NULL,
    sha256 TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    stored_path TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('pdf', 'docx', 'pptx', 'xlsx')),
    parser_title TEXT,
    property_title TEXT,
    title TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('queued', 'reading', 'indexing', 'ready', 'failed')),
    error TEXT,
    created TEXT NOT NULL,
    user_title TEXT,
    notebook_only INTEGER NOT NULL DEFAULT 0 CHECK (notebook_only IN (0, 1)),
    file_size INTEGER NOT NULL DEFAULT 0,
    modified_time REAL NOT NULL DEFAULT 0
  );
  INSERT INTO sources_new (id, sha256, original_filename, stored_path, type, parser_title, property_title, title, state, error, created, user_title)
    SELECT id, sha256, original_filename, stored_path, type, parser_title, property_title, title, state, error, created, user_title FROM sources;
  DROP TABLE sources;
  ALTER TABLE sources_new RENAME TO sources;
  CREATE UNIQUE INDEX sources_library_sha256_idx ON sources(sha256) WHERE notebook_only = 0;`,
  'ALTER TABLE sources ADD COLUMN ai_title TEXT',
  `CREATE TABLE jobs (
    id TEXT PRIMARY KEY NOT NULL,
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    input TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('queued', 'running', 'waiting', 'failed', 'cancelled', 'done')),
    error TEXT
  );
  CREATE INDEX jobs_notebook_id_idx ON jobs(notebook_id);
  CREATE TABLE job_stages (
    job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    name TEXT NOT NULL,
    step TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('queued', 'running', 'waiting', 'failed', 'cancelled', 'done')),
    progress REAL CHECK (progress BETWEEN 0 AND 1),
    output_path TEXT,
    error TEXT,
    PRIMARY KEY (job_id, sort_order)
  );`,
  `CREATE TABLE studio_source_exclusions (
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    PRIMARY KEY (notebook_id, source_id)
  );`,
  `CREATE TABLE tags (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('source', 'notebook')),
    name TEXT NOT NULL,
    created TEXT NOT NULL
  );
  CREATE UNIQUE INDEX tags_kind_name_idx ON tags(kind, lower(name));
  CREATE TABLE source_tags (
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (source_id, tag_id)
  );
  CREATE TABLE notebook_tags (
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (notebook_id, tag_id)
  );`,
  `CREATE TABLE notes (
    id TEXT PRIMARY KEY NOT NULL,
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    title TEXT,
    markdown TEXT NOT NULL DEFAULT '',
    created TEXT NOT NULL,
    updated TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX notes_notebook_id_idx ON notes(notebook_id);`,
  `CREATE TABLE source_details (source_id TEXT PRIMARY KEY REFERENCES sources(id) ON DELETE CASCADE, data TEXT NOT NULL);
  INSERT INTO source_details (source_id, data)
    SELECT id, json_object('fields', json_object('type', CASE WHEN type = 'pdf' THEN '' ELSE 'other' END,
      'authors', json_array(), 'year', '', 'venue', '', 'volume', '', 'issue', '', 'pages', '', 'doi', '', 'url', '', 'citationKey', ''),
      'origins', json_object(), 'aiPages', json_object()) FROM sources;`,
  `CREATE TABLE trashed_source_links (
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    chat_ids TEXT NOT NULL,
    studio_excluded INTEGER NOT NULL,
    PRIMARY KEY (source_id, notebook_id)
  );`,
  `CREATE TABLE note_citations (
    id TEXT PRIMARY KEY NOT NULL,
    note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL,
    source_title TEXT NOT NULL,
    location_type TEXT NOT NULL,
    location_number INTEGER NOT NULL,
    passage_text TEXT NOT NULL,
    quote TEXT NOT NULL
  );`,
  `CREATE TABLE duplicate_pairs (
    newer_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    older_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    decision TEXT CHECK (decision IS NULL OR decision = 'keep-both'),
    PRIMARY KEY (newer_id, older_id)
  );`,
  `CREATE TABLE sources_new (
    id TEXT PRIMARY KEY NOT NULL,
    sha256 TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    stored_path TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('pdf', 'docx', 'pptx', 'xlsx', 'note')),
    parser_title TEXT,
    property_title TEXT,
    title TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('queued', 'reading', 'indexing', 'ready', 'failed')),
    error TEXT,
    created TEXT NOT NULL,
    user_title TEXT,
    notebook_only INTEGER NOT NULL DEFAULT 0 CHECK (notebook_only IN (0, 1)),
    file_size INTEGER NOT NULL DEFAULT 0,
    modified_time REAL NOT NULL DEFAULT 0,
    ai_title TEXT,
    note_id TEXT NULL REFERENCES notes(id) ON DELETE SET NULL
  );
  INSERT INTO sources_new (id, sha256, original_filename, stored_path, type, parser_title, property_title,
    title, state, error, created, user_title, notebook_only, file_size, modified_time, ai_title)
    SELECT id, sha256, original_filename, stored_path, type, parser_title, property_title,
    title, state, error, created, user_title, notebook_only, file_size, modified_time, ai_title FROM sources;
  DROP TABLE sources;
  ALTER TABLE sources_new RENAME TO sources;
  CREATE UNIQUE INDEX sources_library_sha256_idx ON sources(sha256) WHERE notebook_only = 0;
  CREATE UNIQUE INDEX sources_note_id_idx ON sources(note_id) WHERE note_id IS NOT NULL;
  ALTER TABLE answer_citations ADD COLUMN your_note INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE note_citations ADD COLUMN your_note INTEGER NOT NULL DEFAULT 0;`,
  `CREATE TABLE source_enrichment (
    source_id TEXT PRIMARY KEY REFERENCES sources(id) ON DELETE CASCADE,
    state TEXT NOT NULL CHECK (state IN ('queued', 'running', 'done', 'failed')),
    step TEXT, done INTEGER, total INTEGER, error TEXT, updated TEXT NOT NULL
  );
  CREATE TABLE source_figures (
    id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    sort_order INTEGER, page INTEGER, bbox TEXT, caption TEXT NOT NULL DEFAULT '', image_path TEXT NOT NULL
  );
  ALTER TABLE passages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'equation', 'table-row'));
  INSERT INTO settings (key, value) VALUES ('enrichment.auto', '1');`,
  `ALTER TABLE source_figures ADD COLUMN description TEXT;
  ALTER TABLE source_enrichment ADD COLUMN sidecar_saved INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE answer_citations ADD COLUMN figure_id TEXT;
  ALTER TABLE note_citations ADD COLUMN figure_id TEXT;
  DROP TRIGGER passages_ai;
  DROP TRIGGER passages_ad;
  DROP TRIGGER passages_au;
  CREATE TABLE passages_new (
    id TEXT PRIMARY KEY NOT NULL,
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    location_type TEXT NOT NULL CHECK (location_type IN ('page', 'slide', 'sheet', 'document')),
    location_number INTEGER NOT NULL,
    text TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'equation', 'table-row', 'figure-caption', 'figure-description')),
    figure_id TEXT
  );
  INSERT INTO passages_new (rowid, id, source_id, location_type, location_number, text, kind)
    SELECT rowid, id, source_id, location_type, location_number, text, kind FROM passages;
  DROP TABLE passages;
  ALTER TABLE passages_new RENAME TO passages;
  CREATE INDEX passages_source_id_idx ON passages(source_id);
  CREATE TRIGGER passages_ai AFTER INSERT ON passages BEGIN
    INSERT INTO passages_fts(rowid, text) VALUES (new.rowid, new.text);
  END;
  CREATE TRIGGER passages_ad AFTER DELETE ON passages BEGIN
    INSERT INTO passages_fts(passages_fts, rowid, text) VALUES ('delete', old.rowid, old.text);
  END;
  CREATE TRIGGER passages_au AFTER UPDATE ON passages BEGIN
    INSERT INTO passages_fts(passages_fts, rowid, text) VALUES ('delete', old.rowid, old.text);
    INSERT INTO passages_fts(rowid, text) VALUES (new.rowid, new.text);
  END;`,
  `UPDATE default_line_up SET voice_id = CASE voice_id
    WHEN 'theo' THEN 'david'
    WHEN 'maya' THEN 'siren'
    WHEN 'ethan' THEN 'ryan'
    WHEN 'isla' THEN 'lauren'
    WHEN 'jess' THEN 'jarnathan'
    WHEN 'nora' THEN 'hope'
    WHEN 'oliver' THEN 'jessica'
    WHEN 'sam' THEN 'karina'
    ELSE voice_id
  END
  WHERE voice_id IN ('theo', 'maya', 'ethan', 'isla', 'jess', 'nora', 'oliver', 'sam');`,
  `CREATE TABLE artifacts (
    id TEXT PRIMARY KEY NOT NULL,
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind = 'podcast'),
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    job_id TEXT NOT NULL UNIQUE,
    duration_seconds REAL NOT NULL,
    line_up TEXT NOT NULL,
    source_ids TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX artifacts_notebook_id_idx ON artifacts(notebook_id);`,
  `UPDATE default_line_up SET voice_id = CASE slot
    WHEN 1 THEN 'ryan'
    WHEN 2 THEN 'lauren'
    WHEN 3 THEN 'siren'
    WHEN 4 THEN 'jarnathan'
  END WHERE slot BETWEEN 1 AND 4;`,
  `CREATE TABLE jobs_new (
    id TEXT PRIMARY KEY NOT NULL,
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    type TEXT NOT NULL, title TEXT NOT NULL, input TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('queued', 'running', 'waiting', 'paused', 'failed', 'cancelled', 'done')),
    error TEXT, queue_order INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0
  );
  INSERT INTO jobs_new SELECT id, notebook_id, type, title, input, state, error, rowid, 0 FROM jobs ORDER BY rowid;
  DROP TABLE jobs;
  ALTER TABLE jobs_new RENAME TO jobs;
  CREATE INDEX jobs_notebook_id_idx ON jobs(notebook_id);
  CREATE TABLE job_stages_new (
    job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL, name TEXT NOT NULL, step TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('queued', 'running', 'waiting', 'paused', 'failed', 'cancelled', 'done')),
    progress REAL CHECK (progress BETWEEN 0 AND 1), output_path TEXT, error TEXT,
    started_at TEXT, finished_at TEXT,
    PRIMARY KEY (job_id, sort_order)
  );
  INSERT INTO job_stages_new SELECT job_id, sort_order, name, step, state, progress, output_path, error, NULL, NULL FROM job_stages;
  DROP TABLE job_stages;
  ALTER TABLE job_stages_new RENAME TO job_stages;`,
  `CREATE TABLE IF NOT EXISTS artifact_themes (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    data TEXT NOT NULL,
    builtin INTEGER NOT NULL CHECK (builtin IN (0, 1)),
    copied_from TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS artifact_themes_name_idx ON artifact_themes(lower(name));
  CREATE TABLE IF NOT EXISTS illustration_styles (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    phrase TEXT NOT NULL,
    sheet TEXT,
    builtin INTEGER NOT NULL CHECK (builtin IN (0, 1)),
    copied_from TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS illustration_styles_name_idx ON illustration_styles(lower(name));
  CREATE TABLE IF NOT EXISTS artifact_theme_settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);`,
  `CREATE TABLE artifacts_new (
    id TEXT PRIMARY KEY NOT NULL,
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('podcast', 'slides')),
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    job_id TEXT NOT NULL UNIQUE,
    duration_seconds REAL NOT NULL,
    line_up TEXT NOT NULL,
    source_ids TEXT NOT NULL,
    deleted_at TEXT
  );
  INSERT INTO artifacts_new SELECT * FROM artifacts;
  DROP TABLE artifacts;
  ALTER TABLE artifacts_new RENAME TO artifacts;
  CREATE INDEX artifacts_notebook_id_idx ON artifacts(notebook_id);`,
  `DROP TRIGGER passages_ai;
  DROP TRIGGER passages_ad;
  DROP TRIGGER passages_au;
  CREATE TABLE passages_new (
    id TEXT PRIMARY KEY NOT NULL,
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    location_type TEXT NOT NULL CHECK (location_type IN ('page', 'slide', 'sheet', 'document')),
    location_number INTEGER NOT NULL,
    text TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'equation', 'table-row', 'code', 'figure-caption', 'figure-description')),
    figure_id TEXT,
    code_language TEXT,
    line_numbers TEXT
  );
  INSERT INTO passages_new (rowid, id, source_id, location_type, location_number, text, kind, figure_id)
    SELECT rowid, id, source_id, location_type, location_number, text, kind, figure_id FROM passages;
  DROP TABLE passages;
  ALTER TABLE passages_new RENAME TO passages;
  CREATE INDEX passages_source_id_idx ON passages(source_id);
  CREATE TRIGGER passages_ai AFTER INSERT ON passages BEGIN
    INSERT INTO passages_fts(rowid, text) VALUES (new.rowid, new.text);
  END;
  CREATE TRIGGER passages_ad AFTER DELETE ON passages BEGIN
    INSERT INTO passages_fts(passages_fts, rowid, text) VALUES ('delete', old.rowid, old.text);
  END;
  CREATE TRIGGER passages_au AFTER UPDATE ON passages BEGIN
    INSERT INTO passages_fts(passages_fts, rowid, text) VALUES ('delete', old.rowid, old.text);
    INSERT INTO passages_fts(rowid, text) VALUES (new.rowid, new.text);
  END;`,
  "INSERT OR IGNORE INTO settings (key, value) VALUES ('grounding.enabled', '0');",
  `CREATE TABLE artifacts_new (
    id TEXT PRIMARY KEY NOT NULL,
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('podcast', 'slides', 'video')),
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    job_id TEXT NOT NULL UNIQUE,
    duration_seconds REAL NOT NULL,
    line_up TEXT NOT NULL,
    source_ids TEXT NOT NULL,
    deleted_at TEXT
  );
  INSERT INTO artifacts_new SELECT * FROM artifacts;
  DROP TABLE artifacts;
  ALTER TABLE artifacts_new RENAME TO artifacts;
  CREATE INDEX artifacts_notebook_id_idx ON artifacts(notebook_id);`,
]

export interface AppDatabase {
  all(sql: string, ...parameters: (string | number | null)[]): Record<string, unknown>[]
  get(sql: string, ...parameters: (string | number | null)[]): Record<string, unknown> | undefined
  run(sql: string, ...parameters: (string | number | null)[]): void
  transaction<T>(fn: () => T): T
  close(): void
}

export function openDatabase(path: string): AppDatabase {
  const database = new DatabaseSync(path, { allowExtension: true })

  try {
    database.exec('PRAGMA foreign_keys = ON')
    database.exec('PRAGMA journal_mode = WAL')
    database.loadExtension(vectorExtensionPath)
    const version = database.prepare('PRAGMA user_version').get()!.user_version as number
    for (let index = version; index < migrations.length; index++) {
      if (index === 10 || index === 13 || index === 23 || index === 29) database.exec('PRAGMA foreign_keys = OFF')
      database.exec('BEGIN')
      try {
        database.exec(migrations[index])
        database.exec(`PRAGMA user_version = ${index + 1}`)
        database.exec('COMMIT')
      } catch (error) {
        database.exec('ROLLBACK')
        throw error
      } finally {
        if (index === 10 || index === 13 || index === 23 || index === 29) database.exec('PRAGMA foreign_keys = ON')
      }
    }
    if (version === 0) {
      database.exec(`UPDATE default_line_up SET voice_id = CASE slot
        WHEN 1 THEN 'ryan'
        WHEN 2 THEN 'lauren'
        WHEN 3 THEN 'siren'
        WHEN 4 THEN 'jarnathan'
      END`)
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
