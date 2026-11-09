import type { ExecFileOptions } from 'node:child_process'
import { delimiter } from 'node:path'
import { beforeEach, expect, test, vi } from 'vitest'
import { defaultSetupPaths } from './setup'
import { createSetupProbes } from './setup-runtime'

const { run } = vi.hoisted(() => ({
  run: vi.fn<(file: string, args: string[], options: ExecFileOptions) => Promise<{ stdout: string; stderr: string }>>(),
}))

vi.mock('node:child_process', async importOriginal => {
  const original = await importOriginal<typeof import('node:child_process')>()
  const { promisify } = await import('node:util')
  return { ...original, execFile: Object.assign(vi.fn(), { [promisify.custom]: run }) }
})

beforeEach(() => { run.mockReset().mockResolvedValue({ stdout: 'Ready', stderr: '' }) })

test.each([
  ['llama-server', 'C:/Citadex/runtimes/llama.cpp/b12192'],
  ['audio.cpp', 'C:/Citadex/runtimes/audio.cpp/v0.9.4'],
  ['Docling', '.'],
] as const)('Setup launches %s with its runtime DLL folders first in PATH', async (engine, directory) => {
  const result = await createSetupProbes(defaultSetupPaths).selfTest(engine)
  expect(result).toEqual({ passed: true, detail: 'Ready' })
  const options = run.mock.calls[0][2]
  const env = options.env!
  const pathKey = Object.keys(env).find(key => key.toLowerCase() === 'path')!
  expect(env[pathKey]?.startsWith(`${directory}/cudart-runtime${delimiter}${directory}${delimiter}`)).toBe(true)
  expect(options).toMatchObject({ timeout: 20_000, windowsHide: true })
  if (engine === 'Docling') expect(env.HF_HUB_OFFLINE).toBe('1')
})
