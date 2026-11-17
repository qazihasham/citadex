import { randomUUID } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import type { Artifact, Podcast, PodcastLineUpSnapshot, Workspace } from '../shared/citadex'
import type { AppDatabase } from './database'
import { readMonoPcmWav } from './higgs'
import { resolveIllustrationMediaPath } from './media'
import type { SlidesArtifact, SlidesInput } from '../shared/slides'
import type { Deck, DeckPicture } from '../shared/deck'
import type { VerificationReport } from './grounding'
import type { SlidesVideoSettings, VideoArtifact, VideoScript } from '../shared/video'
import type { NarrationTiming } from './video-audio'

export function artifactDirectory(storageRoot: string, id: string): string {
  const root = resolve(storageRoot, 'Artifacts')
  const directory = resolve(root, id)
  if (dirname(directory) !== root) throw new Error('Invalid Artifact directory')
  return directory
}

/** The Sources a video was made from: for Slides to video, the deck Source first, then the others. */
function videoSourceIds(settings: VideoScript['settings']): string[] {
  if (!('deckSourceId' in settings)) return settings.sourceIds
  const { deckSourceId, sourceIds } = settings as SlidesVideoSettings
  return [deckSourceId, ...sourceIds.filter(id => id !== deckSourceId)]
}

/** Every picture of a deck: each slide's own, then those of a picture grid or a pair. */
function deckPictures(deck: Deck): DeckPicture[] {
  return deck.slides.flatMap(slide => [slide.picture, ...('pictures' in slide && Array.isArray(slide.pictures) ? slide.pictures.map(item => item.picture) : [])])
    .filter((picture): picture is DeckPicture => Boolean(picture))
}

/** Illustrations are kept in the Artifact's `illustrations/` folder and saved in its script by this relative path. */
const savedIllustration = /^illustrations\//

type VideoFormatFiles = Record<'landscape' | 'portrait', string | undefined>

function mapArtifact(row: Record<string, unknown>): Artifact {
  return { id: String(row.id), notebookId: String(row.notebook_id), kind: row.kind as Artifact['kind'], title: String(row.title),
    created: String(row.created_at), durationSeconds: Number(row.duration_seconds), sourceIds: JSON.parse(String(row.source_ids)) }
}

export function createArtifacts(database: AppDatabase, options: {
  storageRoot: string
  workspace: Pick<Workspace, 'recordActivity'>
  now?: () => Date
  onChanged?(notebookId: string): void
}) {
  const now = options.now ?? (() => new Date())
  function getRow(id: string) {
    const row = database.get('SELECT * FROM artifacts WHERE id = ? AND deleted_at IS NULL', id)
    if (!row) throw new Error('Artifact not found')
    return row
  }
  return {
    audioMediaPath(id: string): string {
      getRow(id)
      return join(artifactDirectory(options.storageRoot, id), 'audio.wav')
    },
    /** The saved MP4 of a video Artifact in one format, or null when that format was not rendered. */
    videoMediaPath(id: string, format: 'landscape' | 'portrait'): string | null {
      const row = getRow(id)
      if (row.kind !== 'video') return null
      const directory = artifactDirectory(options.storageRoot, id)
      const files = JSON.parse(readFileSync(join(directory, 'formats.json'), 'utf8')) as Record<'landscape' | 'portrait', string | undefined>
      return files[format] ? join(directory, files[format]) : null
    },
    listArtifacts(notebookId: string): Artifact[] {
      return database.all('SELECT * FROM artifacts WHERE notebook_id = ? AND deleted_at IS NULL ORDER BY created_at DESC, rowid DESC', notebookId).map(mapArtifact)
    },
    getPodcast(id: string): Podcast {
      const row = getRow(id)
      if (row.kind !== 'podcast') throw new Error('Artifact is not a podcast')
      const directory = artifactDirectory(options.storageRoot, id)
      return { ...mapArtifact(row), lineUp: JSON.parse(String(row.line_up)), audioUrl: `citadex-media://artifacts/${id}/audio.wav`,
        lines: JSON.parse(readFileSync(join(directory, 'transcript.json'), 'utf8')).lines,
        report: JSON.parse(readFileSync(join(directory, 'report.json'), 'utf8')) }
    },
    getSlides(id: string): SlidesArtifact {
      const row = getRow(id)
      if (row.kind !== 'slides') throw new Error('Artifact is not a slide deck')
      const directory = artifactDirectory(options.storageRoot, id)
      return { ...mapArtifact(row), kind: 'slides',
        deck: JSON.parse(readFileSync(join(directory, 'deck.json'), 'utf8')),
        settings: JSON.parse(readFileSync(join(directory, 'settings.json'), 'utf8')),
        report: JSON.parse(readFileSync(join(directory, 'report.json'), 'utf8')) }
    },
    saveSlides(input: { jobId: string; notebookId: string; settings: SlidesInput; deck: Deck; report: VerificationReport }): Artifact {
      const existing = database.get('SELECT * FROM artifacts WHERE job_id = ?', input.jobId)
      if (existing) return mapArtifact(existing)
      const id = randomUUID()
      const directory = artifactDirectory(options.storageRoot, id)
      const temporary = `${directory}.tmp`
      try {
        mkdirSync(temporary, { recursive: true })
        writeFileSync(join(temporary, 'deck.json'), JSON.stringify(input.deck))
        writeFileSync(join(temporary, 'settings.json'), JSON.stringify(input.settings))
        writeFileSync(join(temporary, 'report.json'), JSON.stringify(input.report))
        renameSync(temporary, directory)
        database.transaction(() => {
          database.run(`INSERT INTO artifacts (id, notebook_id, kind, title, created_at, job_id, duration_seconds, line_up, source_ids)
            VALUES (?, ?, 'slides', ?, ?, ?, 0, '{}', ?)`, id, input.notebookId, input.deck.title, now().toISOString(), input.jobId, JSON.stringify(input.settings.sourceIds))
          options.workspace.recordActivity(input.notebookId)
        })
      } catch (error) {
        rmSync(temporary, { recursive: true, force: true })
        rmSync(directory, { recursive: true, force: true })
        throw error
      }
      options.onChanged?.(input.notebookId)
      return mapArtifact(getRow(id))
    },
    getVideo(id: string): VideoArtifact {
      const row = getRow(id)
      if (row.kind !== 'video') throw new Error('Artifact is not a video')
      const directory = artifactDirectory(options.storageRoot, id)
      const files = JSON.parse(readFileSync(join(directory, 'formats.json'), 'utf8')) as VideoFormatFiles
      const script = JSON.parse(readFileSync(join(directory, 'script.json'), 'utf8')) as VideoScript
      // Slides to video keeps its page images, and every video its Illustrations and narration lines, in the Artifact folder
      // by relative path, so a later format can be rendered after the Job folder is gone; callers get file paths.
      for (const slide of script.deck.slides) if (slide.layout === 'SourcePage' && !isAbsolute(slide.image)) slide.image = join(directory, slide.image)
      for (const picture of deckPictures(script.deck)) if (savedIllustration.test(picture.src)) picture.src = join(directory, picture.src)
      const timings = (JSON.parse(readFileSync(join(directory, 'timings.json'), 'utf8')) as NarrationTiming[]).map(timing => ({ ...timing, file: resolve(directory, timing.file) }))
      return { ...mapArtifact(row), kind: 'video', script, timings,
        report: JSON.parse(readFileSync(join(directory, 'report.json'), 'utf8')),
        formats: Object.fromEntries((['landscape', 'portrait'] as const).flatMap(format => files[format] ? [[format, join(directory, files[format])]] : [])) }
    },
    /**
     * `formats` maps each format to the finished MP4 in the Job; the files are copied into the Artifact folder.
     * So are the narration lines (`timings` name files in `audioDirectory`), the Illustrations and, for Slides to video, the page images.
     */
    saveVideo(input: { jobId: string; notebookId: string; script: VideoScript; timings: NarrationTiming[]; audioDirectory: string;
      formats: { landscape?: string; portrait?: string }; durationSeconds: number }): Artifact {
      const existing = database.get('SELECT * FROM artifacts WHERE job_id = ?', input.jobId)
      if (existing) return mapArtifact(existing)
      const id = randomUUID()
      const directory = artifactDirectory(options.storageRoot, id)
      const temporary = `${directory}.tmp`
      try {
        mkdirSync(temporary, { recursive: true })
        const files: Record<string, string> = {}
        for (const format of ['landscape', 'portrait'] as const) {
          const source = input.formats[format]
          if (!source) continue
          files[format] = `video-${format}.mp4`
          copyFileSync(source, join(temporary, files[format]))
        }
        if (!Object.keys(files).length) throw new Error('A video needs at least one format')
        const script: VideoScript = structuredClone(input.script)
        // Slides to video: the page images live in the Job folder, so copy them in and point the saved script at the copies.
        for (const slide of script.deck.slides) {
          if (slide.layout !== 'SourcePage') continue
          const copy = `pages/page-${String(slide.pageNumber).padStart(3, '0')}.png`
          mkdirSync(join(temporary, 'pages'), { recursive: true })
          copyFileSync(slide.image, join(temporary, copy))
          slide.image = copy
        }
        // The Illustrations are in the Job folder too. Source figures stay in the Library and are found by their URL.
        for (const picture of deckPictures(script.deck)) {
          if (!picture.src.startsWith('citadex-media://illustrations/')) continue
          const file = resolveIllustrationMediaPath(options.storageRoot, picture.src)
          if (!file) throw new Error(`Cannot resolve Illustration: ${picture.src}`)
          const copy = `illustrations/${basename(file)}`
          mkdirSync(join(temporary, 'illustrations'), { recursive: true })
          copyFileSync(file, join(temporary, copy))
          picture.src = copy
        }
        // The narration lines are kept, so another format can be rendered later without voicing anything again.
        const timings = input.timings.map(timing => {
          const copy = `narration/${basename(timing.file)}`
          mkdirSync(join(temporary, 'narration'), { recursive: true })
          copyFileSync(resolve(input.audioDirectory, timing.file), join(temporary, copy))
          return { ...timing, file: copy }
        })
        writeFileSync(join(temporary, 'script.json'), JSON.stringify(script))
        writeFileSync(join(temporary, 'timings.json'), JSON.stringify(timings))
        writeFileSync(join(temporary, 'report.json'), JSON.stringify(input.script.report))
        writeFileSync(join(temporary, 'formats.json'), JSON.stringify(files))
        renameSync(temporary, directory)
        database.transaction(() => {
          database.run(`INSERT INTO artifacts (id, notebook_id, kind, title, created_at, job_id, duration_seconds, line_up, source_ids)
            VALUES (?, ?, 'video', ?, ?, ?, ?, '{}', ?)`, id, input.notebookId, input.script.deck.title, now().toISOString(), input.jobId,
          input.durationSeconds, JSON.stringify(videoSourceIds(input.script.settings)))
          options.workspace.recordActivity(input.notebookId)
        })
      } catch (error) {
        rmSync(temporary, { recursive: true, force: true })
        rmSync(directory, { recursive: true, force: true })
        throw error
      }
      options.onChanged?.(input.notebookId)
      return mapArtifact(getRow(id))
    },
    /** Which formats a video Artifact of this Notebook has, or null when there is no such video. */
    videoFormats(notebookId: string, id: string): { landscape: boolean; portrait: boolean } | null {
      const row = database.get("SELECT * FROM artifacts WHERE id = ? AND notebook_id = ? AND kind = 'video' AND deleted_at IS NULL", id, notebookId)
      if (!row) return null
      const files = JSON.parse(readFileSync(join(artifactDirectory(options.storageRoot, id), 'formats.json'), 'utf8')) as VideoFormatFiles
      return { landscape: Boolean(files.landscape), portrait: Boolean(files.portrait) }
    },
    /** Adds the other format's finished MP4 to a saved video: copied into the Artifact folder, then listed in `formats.json`. */
    addVideoFormat(id: string, format: 'landscape' | 'portrait', mp4Path: string): void {
      const row = getRow(id)
      if (row.kind !== 'video') throw new Error('Artifact is not a video')
      const directory = artifactDirectory(options.storageRoot, id)
      const formatsPath = join(directory, 'formats.json')
      const files = JSON.parse(readFileSync(formatsPath, 'utf8')) as VideoFormatFiles
      if (files[format]) throw new Error(`This video already has a ${format} version`)
      const name = `video-${format}.mp4`
      try {
        copyFileSync(mp4Path, join(directory, `${name}.tmp`))
        renameSync(join(directory, `${name}.tmp`), join(directory, name))
        writeFileSync(`${formatsPath}.tmp`, JSON.stringify({ ...files, [format]: name }))
        renameSync(`${formatsPath}.tmp`, formatsPath)
      } catch (error) {
        rmSync(join(directory, `${name}.tmp`), { force: true })
        rmSync(`${formatsPath}.tmp`, { force: true })
        // An MP4 that was copied but never listed is not part of the video.
        rmSync(join(directory, name), { force: true })
        throw error
      }
      options.onChanged?.(String(row.notebook_id))
    },
    renameArtifact(id: string, title: string): void {
      const row = getRow(id)
      const normalized = title.trim()
      if (!normalized) throw new Error('Enter an Artifact title')
      database.run('UPDATE artifacts SET title = ? WHERE id = ?', normalized, id)
      options.onChanged?.(String(row.notebook_id))
    },
    trashArtifact(id: string): void {
      const row = getRow(id)
      database.run('UPDATE artifacts SET deleted_at = ? WHERE id = ?', now().toISOString(), id)
      options.onChanged?.(String(row.notebook_id))
    },
    savePodcast(input: { jobId: string; notebookId: string; sourceIds: string[]; lineUp: PodcastLineUpSnapshot;
      audioPath: string; transcriptPath: string; groundingPath: string }): Artifact {
      const existing = database.get('SELECT * FROM artifacts WHERE job_id = ?', input.jobId)
      if (existing) return mapArtifact(existing)
      const id = randomUUID()
      const directory = artifactDirectory(options.storageRoot, id)
      const temporary = `${directory}.tmp`
      const audio = readMonoPcmWav(readFileSync(input.audioPath))
      const { report } = JSON.parse(readFileSync(input.groundingPath, 'utf8'))
      const title = input.sourceIds.length === 1
        ? `Deep Dive · ${database.get('SELECT title FROM sources WHERE id = ?', input.sourceIds[0])?.title}`
        : `Deep Dive · ${input.sourceIds.length} Sources`
      try {
        mkdirSync(temporary, { recursive: true })
        copyFileSync(input.audioPath, join(temporary, 'audio.wav'))
        copyFileSync(input.transcriptPath, join(temporary, 'transcript.json'))
        writeFileSync(join(temporary, 'report.json'), JSON.stringify(report))
        renameSync(temporary, directory)
        database.transaction(() => {
          database.run(`INSERT INTO artifacts (id, notebook_id, kind, title, created_at, job_id, duration_seconds, line_up, source_ids)
            VALUES (?, ?, 'podcast', ?, ?, ?, ?, ?, ?)`, id, input.notebookId, title, now().toISOString(), input.jobId,
          audio.samples.length / audio.sampleRate, JSON.stringify(input.lineUp), JSON.stringify(input.sourceIds))
          options.workspace.recordActivity(input.notebookId)
        })
      } catch (error) {
        rmSync(temporary, { recursive: true, force: true })
        rmSync(directory, { recursive: true, force: true })
        throw error
      }
      options.onChanged?.(input.notebookId)
      return mapArtifact(getRow(id))
    },
  }
}

export type Artifacts = ReturnType<typeof createArtifacts>
