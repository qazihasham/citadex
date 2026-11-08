import { execFile } from 'node:child_process'

type GpuCommandRunner = (file: string, args: string[], options: { timeout: number; windowsHide: boolean }) => Promise<{ stdout: string }>

const runGpuCommand: GpuCommandRunner = (file, args, options) => new Promise((resolve, reject) => {
  execFile(file, args, options, (error, stdout) => {
    if (error) reject(error)
    else resolve({ stdout })
  })
})

export async function readGpuMemoryMiB(run: GpuCommandRunner = runGpuCommand): Promise<number | null> {
  try {
    const { stdout } = await run('nvidia-smi', ['--query-gpu=memory.total', '--format=csv,noheader,nounits'], { timeout: 5000, windowsHide: true })
    const firstLine = stdout.split(/\r?\n/, 1)[0]?.trim()
    if (!firstLine || !/^\d+$/.test(firstLine)) return null
    const memoryMiB = Number(firstLine)
    return Number.isSafeInteger(memoryMiB) && memoryMiB > 0 ? memoryMiB : null
  } catch {
    return null
  }
}
