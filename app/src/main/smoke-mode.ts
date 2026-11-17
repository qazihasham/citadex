export interface SmokeMode {
  userDataDirectory: string
}

/** Startup smoke check (scripts/smoke-start.mjs): hidden window, throwaway userData and storage. */
export function readSmokeMode(env: Record<string, string | undefined>): SmokeMode | null {
  if (env.CITADEX_SMOKE !== '1') return null
  const userDataDirectory = env.CITADEX_SMOKE_USERDATA
  if (!userDataDirectory) throw new Error('CITADEX_SMOKE=1 needs CITADEX_SMOKE_USERDATA to name a temporary folder')
  return { userDataDirectory }
}
