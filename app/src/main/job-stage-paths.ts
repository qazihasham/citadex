/** Persistent directory used for pieces belonging to one Job stage. */
export function jobStageDirectoryName(stageIndex: number, stageName: string): string {
  return `${String(stageIndex + 1).padStart(2, '0')}-${stageName}`
}
