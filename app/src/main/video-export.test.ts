import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { createVideoExporter } from './video-export'

function setup(formats: { landscape?: string; portrait?: string } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-video-export-'))
  const landscape = join(directory, 'video-landscape.mp4')
  writeFileSync(landscape, 'LANDSCAPE')
  const artifacts = { getVideo: vi.fn(() => ({ title: 'Clockwork: orchard?', formats: { landscape, ...formats } })) }
  return { directory, artifacts, cleanup: () => rmSync(directory, { recursive: true, force: true }) }
}

test('exports the saved MP4 to the chosen file, offering a safe <title>.mp4 name, and returns the path', async () => {
  const { directory, artifacts, cleanup } = setup()
  try {
    const target = join(directory, 'chosen.mp4')
    const showSaveDialog = vi.fn(async () => ({ canceled: false, filePath: target }))
    const exportVideo = createVideoExporter({ artifacts, showSaveDialog })
    expect(await exportVideo('video-1', 'landscape')).toBe(target)
    expect(readFileSync(target, 'utf8')).toBe('LANDSCAPE')
    expect(artifacts.getVideo).toHaveBeenCalledWith('video-1')
    expect(showSaveDialog).toHaveBeenCalledWith({ defaultPath: 'Clockwork_ orchard_.mp4', filters: [{ name: 'MP4 video', extensions: ['mp4'] }] })
  } finally { cleanup() }
})

test('a cancelled save writes nothing and returns null; an unsaved format fails before asking where to save', async () => {
  const { directory, artifacts, cleanup } = setup()
  try {
    const target = join(directory, 'never.mp4')
    const cancelled = createVideoExporter({ artifacts, showSaveDialog: vi.fn(async () => ({ canceled: true, filePath: target })) })
    expect(await cancelled('video-1', 'landscape')).toBeNull()
    expect(() => readFileSync(target)).toThrow()
    const showSaveDialog = vi.fn(async () => ({ canceled: false, filePath: target }))
    await expect(createVideoExporter({ artifacts, showSaveDialog })('video-1', 'portrait')).rejects.toThrow('not saved')
    expect(showSaveDialog).not.toHaveBeenCalled()
  } finally { cleanup() }
})

test('a file that cannot be copied rejects with the reason', async () => {
  const { directory, artifacts, cleanup } = setup()
  try {
    const exportVideo = createVideoExporter({ artifacts, showSaveDialog: async () => ({ canceled: false, filePath: join(directory, 'missing-folder', 'x.mp4') }) })
    await expect(exportVideo('video-1', 'landscape')).rejects.toThrow()
  } finally { cleanup() }
})
