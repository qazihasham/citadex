import type { AppDatabase } from './database'
import type { Settings } from '../shared/citadex'

export function createSettings(database: AppDatabase): Settings {
  return {
    get(key: string): string | null {
      const row = database.get('SELECT value FROM settings WHERE key = ?', key)
      return typeof row?.value === 'string' ? row.value : key === 'library.askAboutOrphans' ? 'true' : null
    },
    set(key: string, value: string): void {
      database.run(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        key,
        value,
      )
    },
  }
}
