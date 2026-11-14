import { posix } from 'node:path'
import manifest from '../../resources/models.json' with { type: 'json' }

export const modelManifest = manifest as Array<{ path: string; bytes: number }>

export type SetupPaths = { storageRoot: string; appDataRoot: string; modelsRoot: string; doclingProject: string }
export type SetupCheckStatus = 'waiting' | 'running' | 'passed' | 'failed'
export type SetupCheckResult = { title: string; status: SetupCheckStatus; detail: string; fix?: string }
export type SetupEngine = 'llama-server' | 'audio.cpp' | 'Docling'
export type SetupProbes = {
  gpuMemoryMiB(): Promise<number | null>
  freeBytes(drive: 'C:' | 'D:'): Promise<number | null>
  fileSize(path: string): Promise<number | null>
  selfTest(engine: SetupEngine): Promise<{ passed: boolean; detail: string }>
}

export async function inspectModelFiles(paths: SetupPaths, probes: SetupProbes, models: typeof modelManifest = modelManifest): Promise<{ found: number; errors: string[] }> {
  const errors: string[] = []
  let found = 0
  for (const model of models) {
    const path = expectedPath(paths.modelsRoot, model.path)
    const size = await probes.fileSize(path)
    if (size === model.bytes) { found++; continue }
    if (size === null) errors.push(`Missing ${path}`)
    else errors.push(`${path}: expected ${formatBytes(model.bytes)} bytes, found ${formatBytes(size)} bytes`)
  }
  return { found, errors }
}

export const illustrationModelManifest = modelManifest.filter(model => model.path.startsWith('image/'))
export async function illustrationModelsAvailable(paths: SetupPaths, probes: SetupProbes): Promise<boolean> {
  return (await inspectModelFiles(paths, probes, illustrationModelManifest)).errors.length === 0
}

const gib = 1024 ** 3
const formatBytes = (bytes: number) => new Intl.NumberFormat('en-US').format(bytes)
const formatDiskSpace = (bytes: number | null) => bytes === null ? 'unavailable' : `${Math.floor(bytes / gib)} GB free`
const expectedPath = (root: string, relative: string) => `${root.replace(/[\\/]+$/, '')}/${relative}`

export async function collectSetupChecks(paths: SetupPaths, probes: SetupProbes): Promise<SetupCheckResult[]> {
  const checks: SetupCheckResult[] = []
  const gpuMiB = await probes.gpuMemoryMiB()
  checks.push(gpuMiB !== null && gpuMiB >= 12_000
    ? { title: 'Graphics card', status: 'passed', detail: `${formatBytes(gpuMiB)} MiB VRAM` }
    : { title: 'Graphics card', status: 'failed', detail: gpuMiB === null ? 'NVIDIA GPU not detected' : `${formatBytes(gpuMiB)} MiB VRAM`, fix: 'Use an NVIDIA GPU with at least 12,000 MiB VRAM.' })

  const [cFree, dFree] = await Promise.all([probes.freeBytes('C:'), probes.freeBytes('D:')])
  const enoughC = cFree !== null && cFree >= 20 * gib
  const enoughD = dFree !== null && dFree >= 50 * gib
  const spaceNeeded = [!enoughC && '20 GB free on C:', !enoughD && '50 GB free on D:'].filter(Boolean).join(' and ')
  checks.push(enoughC && enoughD
    ? { title: 'Disk space', status: 'passed', detail: `C: ${formatDiskSpace(cFree)} · D: ${formatDiskSpace(dFree)}` }
    : { title: 'Disk space', status: 'failed', detail: `C: ${formatDiskSpace(cFree)} · D: ${formatDiskSpace(dFree)}`, fix: `Setup needs ${spaceNeeded}.` })

  const { errors, found } = await inspectModelFiles(paths, probes)
  checks.push(errors.length === 0
    ? { title: 'Model files', status: 'passed', detail: `${found} of ${modelManifest.length} found` }
    : { title: 'Model files', status: 'failed', detail: `${found} of ${modelManifest.length} found`, fix: errors.join('\n') })

  for (const engine of ['llama-server', 'audio.cpp', 'Docling'] as const) {
    const result = await probes.selfTest(engine)
    checks.push(result.passed
      ? { title: engine, status: 'passed', detail: result.detail }
      : { title: engine, status: 'failed', detail: result.detail, fix: `Check the ${engine} installation and try Setup again.` })
  }
  return checks
}

export const defaultSetupPaths: SetupPaths = {
  storageRoot: 'D:/Citadex',
  appDataRoot: 'C:/Citadex',
  modelsRoot: 'C:/Citadex/models',
  doclingProject: 'D:/Desktop/Local NotebookLM/spikes/parse',
}

export const defaultSetupExecutables = {
  llamaServer: 'C:/Citadex/runtimes/llama.cpp/b12192/llama-server.exe',
  audioCli: 'C:/Citadex/runtimes/audio.cpp/v0.9.4/audiocpp_cli.exe',
}

const defaultModelPath = (suffix: string) => `${defaultSetupPaths.modelsRoot}/${modelManifest.find(model => model.path.endsWith(suffix))!.path}`
export const defaultLlamaPaths = {
  executablePath: defaultSetupExecutables.llamaServer,
  chatModelPath: defaultModelPath('Qwen3.5-9B-Q5_K_M.gguf'),
  mmprojPath: defaultModelPath('mmproj-F16.gguf'),
  embeddingModelPath: defaultModelPath('embeddinggemma-2-Q8_0.gguf'),
}

export const defaultHiggsPaths = {
  executablePath: defaultSetupExecutables.audioCli,
  modelPath: posix.dirname(defaultModelPath('higgs-audio-v3-tts-4b-q8_0.gguf')),
}
