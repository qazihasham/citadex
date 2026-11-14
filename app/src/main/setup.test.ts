import { expect, test } from 'vitest'
import { collectSetupChecks, defaultHiggsPaths, illustrationModelManifest, illustrationModelsAvailable, modelManifest, type SetupPaths, type SetupProbes } from './setup'

const paths: SetupPaths = { storageRoot: 'D:/Citadex', appDataRoot: 'C:/Citadex', modelsRoot: 'C:/Citadex/models', doclingProject: 'D:/Citadex/spikes/parse' }
const passing: SetupProbes = {
  gpuMemoryMiB: async () => 12282,
  freeBytes: async () => 60 * 1024 ** 3,
  fileSize: async path => modelManifest.find(model => path.endsWith(model.path))?.bytes ?? null,
  selfTest: async () => ({ passed: true, detail: 'Ready' }),
}

test('setup uses the Higgs Q8_0 manifest entry and its folder for podcast voicing', () => {
  expect(modelManifest.filter(model => model.path.startsWith('audio/'))).toEqual([
    { path: 'audio/Higgs-Audio-v3-TTS-4B-GGUF/higgs-audio-v3-tts-4b-q8_0.gguf', bytes: 5095359136 },
  ])
  expect(defaultHiggsPaths).toEqual({
    executablePath: 'C:/Citadex/runtimes/audio.cpp/v0.9.4/audiocpp_cli.exe',
    modelPath: 'C:/Citadex/models/audio/Higgs-Audio-v3-TTS-4B-GGUF',
  })
})

test('setup checks pass with sufficient GPU, disk space, model files, and engines', async () => {
  const checks = await collectSetupChecks(paths, passing)
  expect(checks.map(({ title, status }) => [title, status])).toEqual([
    ['Graphics card', 'passed'], ['Disk space', 'passed'], ['Model files', 'passed'],
    ['llama-server', 'passed'], ['audio.cpp', 'passed'], ['Docling', 'passed'],
  ])
})

test('Illustration availability requires each FLUX model file at its manifest size', async () => {
  expect(illustrationModelManifest).toHaveLength(3)
  expect(await illustrationModelsAvailable(paths, passing)).toBe(true)
  const missingPath = illustrationModelManifest[1].path
  const availability = await illustrationModelsAvailable(paths, { ...passing, fileSize: async path => path.endsWith(missingPath) ? null : modelManifest.find(model => path.endsWith(model.path))?.bytes ?? null })
  expect(availability).toBe(false)
})

test('setup reports missing and wrong-size model files with full expected paths', async () => {
  let index = 0
  const checks = await collectSetupChecks(paths, {
    ...passing,
    fileSize: async () => [null, 12, ...modelManifest.slice(2).map(model => model.bytes)][index++],
  })
  const models = checks.find(check => check.title === 'Model files')!
  expect(models.status).toBe('failed')
  expect(models.detail).toBe('6 of 8 found')
  expect(models.fix?.split('\n')).toEqual([
    `Missing C:/Citadex/models/${modelManifest[0].path}`,
    `C:/Citadex/models/${modelManifest[1].path}: expected ${new Intl.NumberFormat('en-US').format(modelManifest[1].bytes)} bytes, found 12 bytes`,
  ])
})

test('setup reports GPU and per-drive free-space thresholds independently', async () => {
  const checks = await collectSetupChecks(paths, {
    ...passing,
    gpuMemoryMiB: async () => 11999,
    freeBytes: async drive => drive === 'C:' ? 19 * 1024 ** 3 : 51 * 1024 ** 3,
  })
  expect(checks[0]).toMatchObject({ status: 'failed', fix: expect.stringContaining('12,000 MiB') })
  expect(checks[1]).toMatchObject({ status: 'failed', fix: expect.stringContaining('C:') })
})

test.each([
  [492406030336, 617782792192, 'passed', 'C: 458 GB free · D: 575 GB free', undefined],
  [20 * 1024 ** 3 - 1, 60 * 1024 ** 3, 'failed', 'C: 19 GB free · D: 60 GB free', 'Setup needs 20 GB free on C:.'],
  [30 * 1024 ** 3, 50 * 1024 ** 3 - 1, 'failed', 'C: 30 GB free · D: 49 GB free', 'Setup needs 50 GB free on D:.'],
  [null, 0, 'failed', 'C: unavailable · D: 0 GB free', 'Setup needs 20 GB free on C: and 50 GB free on D:.'],
] as const)('setup shows whole GB of disk space for C: %s and D: %s', async (cFree, dFree, status, detail, fix) => {
  const checks = await collectSetupChecks(paths, {
    ...passing, freeBytes: async drive => drive === 'C:' ? cFree : dFree,
  })
  const disk = checks.find(check => check.title === 'Disk space')!
  expect(disk.status).toBe(status)
  expect(disk.detail).toBe(detail)
  expect(disk.fix).toBe(fix)
})

test('a failed engine self-test includes the engine failure detail and fix', async () => {
  const checks = await collectSetupChecks(paths, {
    ...passing,
    selfTest: async engine => engine === 'audio.cpp' ? { passed: false, detail: 'Exited with code 1' } : { passed: true, detail: 'Ready' },
  })
  expect(checks.find(check => check.title === 'audio.cpp')).toMatchObject({ status: 'failed', detail: 'Exited with code 1', fix: expect.stringContaining('audio.cpp') })
})

