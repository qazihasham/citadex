import type { AppDatabase } from './database'
import type { Settings, VideoDefaults, SlidesDefaults } from '../shared/citadex'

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
    videoDefaults(): VideoDefaults {
      const length = Number(this.get('video.lengthMinutes'))
      const format = this.get('video.format')
      const teachingStyle = this.get('video.teachingStyle')
      return {
        presenterVoiceId: this.get('video.presenterVoiceId') || 'ryan',
        lengthMinutes: Number.isInteger(length) && length >= 1 && length <= 60 ? length : 10,
        format: format === '9:16' ? '9:16' : '16:9',
        teachingStyle: teachingStyle === 'Simple' || teachingStyle === 'Expert' ? teachingStyle : 'Standard',
      }
    },
    slidesDefaults(): SlidesDefaults {
      const count = Number(this.get('slides.slideCount'))
      return {
        instructions: this.get('slides.instructions') ?? '',
        slideCount: count === 8 || count === 20 ? count : 12,
      }
    },
  }
}
