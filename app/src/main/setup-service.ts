import type { Settings } from '../shared/citadex'
import { collectSetupChecks, defaultLlamaPaths, defaultSetupExecutables, defaultSetupPaths, illustrationModelsAvailable, modelManifest, type SetupPaths, type SetupProbes } from './setup'

export interface SetupFileSystem { mkdir(path: string, options: { recursive: true }): void }
export interface SetupService {
  paths(): SetupPaths
  check(paths: SetupPaths): ReturnType<typeof collectSetupChecks>
  illustrationModelsAvailable(): Promise<boolean>
  complete(paths: SetupPaths, createStorageRoot: boolean): void
}

export function createSetupService(settings: Settings, probesFor: (paths: SetupPaths) => SetupProbes, fileSystem: SetupFileSystem): SetupService {
  return {
    paths() {
      const appDataRoot = settings.get('app.dataRoot') || defaultSetupPaths.appDataRoot
      return {
        storageRoot: settings.get('storage.root') || defaultSetupPaths.storageRoot,
        appDataRoot,
        modelsRoot: settings.get('models.folder') || `${appDataRoot.replace(/[\\/]+$/, '')}/models`,
        doclingProject: settings.get('engines.doclingProjectPath') || defaultSetupPaths.doclingProject,
      }
    },
    check(paths) { return collectSetupChecks(paths, probesFor(paths)) },
    async illustrationModelsAvailable() { const paths = this.paths(); return illustrationModelsAvailable(paths, probesFor(paths)) },
    complete(paths, createStorageRoot) {
      validateSetupPaths(paths)
      if (createStorageRoot) fileSystem.mkdir(paths.storageRoot, { recursive: true })
      const chat = modelManifest.find(model => model.path.endsWith('Qwen3.5-9B-Q5_K_M.gguf'))!
      const embedding = modelManifest.find(model => model.path.endsWith('embeddinggemma-2-Q8_0.gguf'))!
      const modelPath = (relative: string) => `${paths.modelsRoot.replace(/[\\/]+$/, '')}/${relative}`
      settings.set('storage.root', paths.storageRoot)
      settings.set('app.dataRoot', paths.appDataRoot)
      settings.set('models.folder', paths.modelsRoot)
      settings.set('models.chatPath', modelPath(chat.path))
      settings.set('models.embeddingPath', modelPath(embedding.path))
      settings.set('engines.llamaServerPath', defaultLlamaPaths.executablePath)
      settings.set('engines.audioCliPath', defaultSetupExecutables.audioCli)
      settings.set('engines.doclingProjectPath', paths.doclingProject)
      settings.set('setup.completedAt', new Date().toISOString())
    },
  }
}

export function validateSetupPaths(value: unknown): asserts value is SetupPaths {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError('Setup paths are invalid')
  const paths = value as Record<string, unknown>
  if (typeof paths.storageRoot !== 'string' || !/^D:[\\/]/i.test(paths.storageRoot)
    || typeof paths.appDataRoot !== 'string' || !/^C:[\\/]/i.test(paths.appDataRoot)
    || typeof paths.modelsRoot !== 'string' || !/^C:[\\/]/i.test(paths.modelsRoot)
    || typeof paths.doclingProject !== 'string' || !paths.doclingProject.trim()) {
    throw new TypeError('Choose a storage folder on D: and app-data and models folders on C:')
  }
}
