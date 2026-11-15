import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import JSZip from 'jszip'
import { expect, test, vi } from 'vitest'
import { createSlidesExporter } from './slides-export'
import { openDatabase } from './database'
import { createWorkspace } from './workspace'
import { createArtifacts } from './artifacts'
import type { SlidesInput } from '../shared/slides'
import type { ScenePageManifest } from '../shared/scene-export'

test('exports a saved deck through a secure hidden player, saves editable PPTX, and cleans up on cancellation and errors', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-slides-export-'))
  const databasePath = join(directory, 'citadex.db')
  const database = openDatabase(databasePath)
  const workspace = createWorkspace(database)
  const notebook = workspace.create('Research')
  const artifacts = createArtifacts(database, { storageRoot: directory, workspace })
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
  const imagePath = join(directory, 'Library', 'source', 'figure.png')
  mkdirSync(join(directory, 'Library', 'source'), { recursive: true })
  writeFileSync(imagePath, Buffer.from(png, 'base64'))
  database.run("INSERT INTO settings (key, value) VALUES ('storage.root', ?)", directory)
  database.run("INSERT INTO sources (id, sha256, original_filename, stored_path, type, title, state, created) VALUES ('source', 'source', 'study.pdf', 'study.pdf', 'pdf', 'Study', 'ready', 'now')")
  database.run("INSERT INTO source_figures (id, source_id, sort_order, page, bbox, caption, image_path) VALUES ('figure-1', 'source', 0, 1, '[]', 'Result', ?)", imagePath)
  const deck = { id: 'deck', title: 'Findings', theme: { id: 'paper', tokens: {} }, style: {}, slides: [
    { layout: 'Text and picture' as const, title: 'Measured findings', notes: 'Explain this.', citations: [], bullets: [],
      picture: { kind: 'source-figure' as const, src: 'citadex-media://figures/figure-1', alt: 'Result', credit: 'Figure 1 · Study' } },
  ] }
  const artifact = artifacts.saveSlides({ jobId: 'slides-job', notebookId: notebook.id, settings: { sourceIds: [] } as unknown as SlidesInput,
    deck, report: { units: [], cuts: [], passedAfterRepair: [] } })
  const page: ScenePageManifest = { layout: 'Title', width: 1920, height: 1080, background: 'FAF8F3', notes: 'Explain this.', elements: [
    { type: 'text', box: { x: 144, y: 144, width: 720, height: 96 }, runs: [{ text: 'Measured findings', fontFamily: 'Lora', fontSize: 48, fontWeight: 700, color: '102030', italic: false }] },
    { type: 'picture', box: { x: 1008, y: 288, width: 576, height: 432 }, src: `data:image/png;base64,${png}`, naturalWidth: 1, naturalHeight: 1, fit: 'contain', alt: 'Result', credit: 'Figure 1 · Study' },
  ] }
  const executeJavaScript = vi.fn(async (script: string) => {
    if (script.includes('.prepareDeck(')) {
      expect(script).toContain('Measured findings')
      expect(script).toContain(`data:image/png;base64,${png}`)
      return 1
    }
    if (script.includes('.show(')) return { overflow: [] }
    if (script.includes('.manifest(')) return page
    if (script.includes('.print(')) return 1
    throw new Error(`Unexpected player command: ${script}`)
  })
  const window = { setContentSize: vi.fn(), loadFile: vi.fn(async () => {}), loadURL: vi.fn(async () => {}), destroy: vi.fn(),
    webContents: { executeJavaScript, printToPDF: vi.fn(async () => Buffer.from('Chromium PDF')), setWindowOpenHandler: vi.fn(), on: vi.fn() } }
  const createWindow = vi.fn(() => window)
  const showSaveDialog = vi.fn(async () => ({ canceled: false, filePath: join(directory, 'Findings.pptx') }))
  const exporter = createSlidesExporter({ artifacts, databasePath, createWindow, player: { file: 'player/scene.html' }, showSaveDialog })
  try {
    expect(await exporter(artifact.id, 'pptx')).toBe(join(directory, 'Findings.pptx'))
    expect(createWindow).toHaveBeenCalledWith(expect.objectContaining({ show: false,
      webPreferences: expect.objectContaining({ contextIsolation: true, nodeIntegration: false, sandbox: true }) }))
    expect(window.loadFile).toHaveBeenCalledWith('player/scene.html')
    expect(window.destroy).toHaveBeenCalledOnce()
    expect(showSaveDialog).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: 'Findings.pptx', filters: [{ name: 'PowerPoint presentation', extensions: ['pptx'] }] }))
    const zip = await JSZip.loadAsync(readFileSync(join(directory, 'Findings.pptx')))
    expect(await zip.file('ppt/slides/slide1.xml')!.async('string')).toContain('Measured findings')
    expect(await zip.file('ppt/notesSlides/notesSlide1.xml')!.async('string')).toContain('Explain this.')
    expect(Object.keys(zip.files).filter(name => /^ppt\/media\/.*\.png$/.test(name))).toHaveLength(1)
    showSaveDialog.mockResolvedValueOnce({ canceled: true, filePath: '' })
    expect(await exporter(artifact.id, 'pdf')).toBeNull()
    expect(window.webContents.printToPDF).toHaveBeenCalledOnce()
    window.loadFile.mockRejectedValueOnce(new Error('Player unavailable'))
    await expect(exporter(artifact.id, 'pptx')).rejects.toThrow('Player unavailable')
    expect(window.destroy).toHaveBeenCalledTimes(3)
    expect(showSaveDialog).toHaveBeenCalledTimes(2)
    await expect(exporter('missing-artifact', 'pptx')).rejects.toThrow('Artifact not found')
    expect(createWindow).toHaveBeenCalledTimes(3)
  } finally { database.close(); rmSync(directory, { recursive: true, force: true }) }
})
