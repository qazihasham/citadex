import { expect, test, vi } from 'vitest'
import { defaultLlamaPaths, defaultSetupPaths } from './setup'
import { createSetupService } from './setup-service'

test('Setup saves selected folders and manifest model paths, creating only the confirmed storage root', () => {
  const values = new Map<string, string>()
  const settings = { get: (key: string) => values.get(key) ?? null, set: (key: string, value: string) => values.set(key, value), videoDefaults: () => ({ presenterVoiceId: 'ryan', lengthMinutes: 10, format: '16:9' as const, teachingStyle: 'Standard' as const }), slidesDefaults: () => ({ instructions: '', slideCount: 12 as const }) }
  const mkdir = vi.fn()
  const setup = createSetupService(settings, () => ({ gpuMemoryMiB: async () => 12_000, freeBytes: async () => 1, fileSize: async () => null, selfTest: async () => ({ passed: true, detail: 'Ready' }) }), { mkdir })
  const paths = { ...defaultSetupPaths, storageRoot: 'D:/Research', appDataRoot: 'C:/CitadexData', modelsRoot: 'C:/CitadexData/models' }

  setup.complete(paths, false)
  expect(mkdir).not.toHaveBeenCalled()
  expect(values.get('storage.root')).toBe('D:/Research')
  expect(values.get('models.folder')).toBe('C:/CitadexData/models')
  expect(values.get('models.chatPath')).toBe('C:/CitadexData/models/llm/qwen3.5-9b/Qwen3.5-9B-Q5_K_M.gguf')
  expect(values.get('models.embeddingPath')).toBe('C:/CitadexData/models/embed/embeddinggemma-2/embeddinggemma-2-Q8_0.gguf')
  expect(values.get('setup.completedAt')).toBeTruthy()

  setup.complete(paths, true)
  expect(mkdir).toHaveBeenCalledWith('D:/Research', { recursive: true })
})

test('Setup paths default to the same llama and embedding model paths used by the engine', () => {
  expect(defaultLlamaPaths).toEqual({
    executablePath: 'C:/Citadex/runtimes/llama.cpp/b12192/llama-server.exe',
    chatModelPath: 'C:/Citadex/models/llm/qwen3.5-9b/Qwen3.5-9B-Q5_K_M.gguf',
    mmprojPath: 'C:/Citadex/models/llm/qwen3.5-9b/mmproj-F16.gguf',
    embeddingModelPath: 'C:/Citadex/models/embed/embeddinggemma-2/embeddinggemma-2-Q8_0.gguf',
  })
})
