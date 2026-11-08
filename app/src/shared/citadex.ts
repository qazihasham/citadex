export interface Settings {
  get(key: string): string | null
  set(key: string, value: string): void
}

export interface Citadex {
  settings: {
    [Method in keyof Settings]: (...args: Parameters<Settings[Method]>) => Promise<ReturnType<Settings[Method]>>
  }
}

export const settingsChannels = {
  get: 'settings:get',
  set: 'settings:set',
} as const
