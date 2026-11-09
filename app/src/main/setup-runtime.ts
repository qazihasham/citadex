import { execFile as execFileCallback } from 'node:child_process'
import { stat, statfs } from 'node:fs/promises'
import { promisify } from 'node:util'
import { readGpuMemoryMiB } from './gpu-memory'
import { createEngineEnvironment } from './engine-process'
import { defaultSetupExecutables, type SetupEngine, type SetupPaths, type SetupProbes } from './setup'

const execFile = promisify(execFileCallback)

async function selfTest(file: string, args: string[], cwd?: string): Promise<{ passed: boolean; detail: string }> {
  try {
    const result = await execFile(file, args, {
      cwd, timeout: 20_000, windowsHide: true,
      env: { ...createEngineEnvironment(file), ...(file === 'uv' ? { HF_HUB_OFFLINE: '1' } : {}) },
      maxBuffer: 1024 * 1024,
    })
    return { passed: true, detail: (result.stdout.trim().split(/\r?\n/, 1)[0] || 'Self-test passed').slice(0, 180) }
  } catch (error) {
    const failure = error as Error & { stderr?: string; code?: string | number }
    return { passed: false, detail: (failure.stderr?.trim().split(/\r?\n/, 1)[0] || failure.message || `Exited with code ${failure.code}`).slice(0, 180) }
  }
}

export function createSetupProbes(paths: SetupPaths): SetupProbes {
  return {
    gpuMemoryMiB: () => readGpuMemoryMiB(),
    async freeBytes(drive) {
      try {
        const info = await statfs(`${drive}/`)
        return Number(info.bavail) * Number(info.bsize)
      } catch { return null }
    },
    async fileSize(path) {
      try { return (await stat(path)).size } catch { return null }
    },
    selfTest(engine: SetupEngine) {
      if (engine === 'llama-server') return selfTest(defaultSetupExecutables.llamaServer, ['--version'])
      if (engine === 'audio.cpp') return selfTest(defaultSetupExecutables.audioCli, ['--help'])
      return selfTest('uv', ['run', '--project', paths.doclingProject, 'parse', '--help'], paths.doclingProject)
    },
  }
}
