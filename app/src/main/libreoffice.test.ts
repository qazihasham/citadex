import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ChildProcess, type SpawnOptions } from 'node:child_process'
import { PassThrough } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { afterEach, expect, test, vi } from 'vitest'
import { convertPptxToPdf, resolveLibreOfficeExecutable } from './libreoffice'

const directories: string[] = []
afterEach(() => {
  vi.useRealTimers()
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function fixture(layout = ['LibreOffice', 'LibreOffice 26', 'program']) {
  const root = mkdtempSync(join(tmpdir(), 'citadex-libreoffice-'))
  directories.push(root)
  const runtimeRoot = join(root, 'runtime')
  const executable = join(runtimeRoot, ...layout, 'soffice.exe')
  mkdirSync(join(runtimeRoot, ...layout), { recursive: true })
  writeFileSync(executable, '')
  return { root, runtimeRoot, executable: executable.replaceAll('\\', '/') }
}

test('resolves soffice.exe in the nested MSI admin-install layout', () => {
  const { runtimeRoot, executable } = fixture()
  expect(resolveLibreOfficeExecutable(runtimeRoot)).toBe(executable)
})

test('also resolves the unpacked runtime with program directly under the version folder', () => {
  const { runtimeRoot, executable } = fixture(['program'])
  expect(resolveLibreOfficeExecutable(runtimeRoot)).toBe(executable)
})

test('reports an incomplete runtime rather than using a system installation', () => {
  const { root } = fixture()
  const emptyRuntime = join(root, 'empty-runtime')
  mkdirSync(emptyRuntime)
  expect(() => resolveLibreOfficeExecutable(emptyRuntime)).toThrow('LibreOffice runtime has no soffice.exe')
})

function fakeRunner(pid: number | null = 42) {
  const child = new ChildProcess()
  if (pid !== null) Object.defineProperty(child, 'pid', { value: pid })
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  const spawnProcess = vi.fn<(command: string, args: string[], options: SpawnOptions) => ChildProcess>(() => child)
  return { child, spawnProcess }
}

test.each([0, 60])('reuses a non-empty PDF %s seconds newer than its PPTX without launching LibreOffice', async age => {
  const { root } = fixture()
  const { spawnProcess } = fakeRunner()
  const pptxPath = join(root, 'deck.pptx')
  const workDir = join(root, 'job')
  const pdfPath = join(workDir, 'deck.pdf')
  mkdirSync(workDir)
  writeFileSync(pptxPath, 'deck')
  writeFileSync(pdfPath, '%PDF-1.7 cached deck')
  const sourceTime = new Date('2026-11-14T00:00:00Z')
  const pdfTime = new Date(sourceTime.getTime() + age * 1000)
  utimesSync(pptxPath, sourceTime, sourceTime)
  utimesSync(pdfPath, pdfTime, pdfTime)
  await expect(convertPptxToPdf(pptxPath, workDir, {
    runtimeRoot: join(root, 'unavailable-runtime'), spawnProcess,
  })).resolves.toBe(pdfPath.replaceAll('\\', '/'))
  expect(spawnProcess).not.toHaveBeenCalled()
  expect(readdirSync(workDir)).toEqual(['deck.pdf'])
})

test.each(['older', 'empty'])('reconverts when the cached PDF is %s', async cached => {
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  const pptxPath = join(root, 'deck.pptx')
  const workDir = join(root, 'job')
  const pdfPath = join(workDir, 'deck.pdf')
  mkdirSync(workDir)
  writeFileSync(pptxPath, 'updated deck')
  writeFileSync(pdfPath, cached === 'empty' ? '' : '%PDF-1.7 old deck')
  const sourceTime = new Date('2026-11-14T00:01:00Z')
  const pdfTime = new Date(cached === 'older' ? '2026-11-14T00:00:00Z' : '2026-11-14T00:02:00Z')
  utimesSync(pptxPath, sourceTime, sourceTime)
  utimesSync(pdfPath, pdfTime, pdfTime)
  spawnProcess.mockImplementation(() => {
    expect(existsSync(pdfPath)).toBe(false)
    queueMicrotask(() => {
      writeFileSync(pdfPath, '%PDF-1.7 updated deck')
      child.emit('close', 0, null)
    })
    return child
  })
  await expect(convertPptxToPdf(pptxPath, workDir, { runtimeRoot, spawnProcess })).resolves.toBe(pdfPath.replaceAll('\\', '/'))
  expect(spawnProcess).toHaveBeenCalledTimes(1)
  expect(readFileSync(pdfPath, 'utf8')).toBe('%PDF-1.7 updated deck')
})

test('converts a PPTX with a private file-URL profile and keeps the PDF in the Job work folder', async () => {
  const { root, runtimeRoot, executable } = fixture()
  const { child, spawnProcess } = fakeRunner()
  const workDir = join(root, 'Job #1')
  const pptxPath = join(root, 'My slides.PPTX')
  const pdfPath = join(workDir, 'My slides.pdf')
  let profilePath = ''
  spawnProcess.mockImplementation((_command?: string, args?: string[]) => {
    const profileArgument = args!.find(arg => arg.startsWith('-env:UserInstallation='))!
    expect(profileArgument).toContain('%20%231')
    profilePath = fileURLToPath(profileArgument.slice('-env:UserInstallation='.length))
    expect(profilePath.startsWith(join(workDir, 'libreoffice-profile-'))).toBe(true)
    expect(existsSync(profilePath)).toBe(true)
    queueMicrotask(() => {
      writeFileSync(pdfPath, '%PDF-1.7 converted deck')
      child.emit('close', 0, null)
    })
    return child
  })
  await expect(convertPptxToPdf(pptxPath, workDir, { runtimeRoot, spawnProcess })).resolves.toBe(pdfPath.replaceAll('\\', '/'))
  expect(spawnProcess).toHaveBeenCalledWith(executable, [
    '--headless', '--norestore', '--nolockcheck', expect.stringMatching(/^-env:UserInstallation=file:\/\/\//),
    '--convert-to', 'pdf', '--outdir', workDir.replaceAll('\\', '/'), pptxPath.replaceAll('\\', '/'),
  ], expect.objectContaining({ cwd: executable.slice(0, executable.lastIndexOf('/')), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }))
  expect(existsSync(profilePath)).toBe(false)
  expect(existsSync(pdfPath)).toBe(true)
})

test('times out by killing the Windows process tree and waits for confirmed exit', async () => {
  vi.useFakeTimers()
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  const killTree = vi.fn(async () => {})
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess, timeoutMs: 50, killTree, platform: 'win32' })
  let finished = false
  const outcome = pending.catch(error => { finished = true; return error as Error })
  await vi.advanceTimersByTimeAsync(50)
  expect(killTree).toHaveBeenCalledExactlyOnceWith(42)
  expect(finished).toBe(false)
  child.emit('close', 1, null)
  expect(await outcome).toMatchObject({ message: 'LibreOffice conversion timed out after 50 ms' })
  expect(vi.getTimerCount()).toBe(0)
})

test('aborts a conversion and waits for both tree termination and close before removing its profile', async () => {
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  const controller = new AbortController()
  let killed!: () => void
  const killTree = vi.fn(() => new Promise<void>(resolve => { killed = resolve }))
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess, signal: controller.signal, killTree, platform: 'win32' })
  let finished = false
  const outcome = pending.catch(error => { finished = true; return error as Error })
  const profilePath = fileURLToPath(spawnProcess.mock.calls[0][1][3].slice('-env:UserInstallation='.length))
  controller.abort()
  expect(killTree).toHaveBeenCalledExactlyOnceWith(42)
  expect(existsSync(profilePath)).toBe(true)
  child.emit('close', null, 'SIGKILL')
  await Promise.resolve()
  expect(finished).toBe(false)
  killed()
  expect(await outcome).toMatchObject({ name: 'AbortError' })
  expect(existsSync(profilePath)).toBe(false)
})

test('does not launch LibreOffice when already aborted, even if the runtime is unavailable', async () => {
  const { root } = fixture()
  const { spawnProcess } = fakeRunner()
  await expect(convertPptxToPdf('deck.pptx', join(root, 'job'), {
    runtimeRoot: join(root, 'missing-runtime'), spawnProcess, signal: AbortSignal.abort(),
  })).rejects.toMatchObject({ name: 'AbortError' })
  expect(spawnProcess).not.toHaveBeenCalled()
  expect(existsSync(join(root, 'job'))).toBe(false)
})

test('reports unsuccessful exits with bounded stderr instead of returning a PDF', async () => {
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess })
  child.stderr?.emit('data', `${'x'.repeat(20_000)}\nCould not open deck`)
  child.emit('close', 7, null)
  const error = await pending.catch(error => error as Error)
  expect(error).toBeInstanceOf(Error)
  expect((error as Error).message).toContain('LibreOffice exited (7)')
  expect((error as Error).message).toContain('Could not open deck')
  expect((error as Error).message.length).toBeLessThan(17_000)
})

test('does not mistake a stale cached PDF for a successful conversion', async () => {
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  writeFileSync(join(root, 'deck.pdf'), '%PDF-1.7 stale output')
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess })
  child.emit('close', 0, null)
  await expect(pending).rejects.toThrow('LibreOffice produced no PDF')
})

test('rejects a non-PPTX input before touching a PDF in the work folder', async () => {
  const { root, runtimeRoot } = fixture()
  const { spawnProcess } = fakeRunner()
  const pdfPath = join(root, 'deck.pdf')
  writeFileSync(pdfPath, '%PDF-1.7 input')
  await expect(convertPptxToPdf(pdfPath, root, { runtimeRoot, spawnProcess })).rejects.toThrow('PPTX')
  expect(existsSync(pdfPath)).toBe(true)
  expect(spawnProcess).not.toHaveBeenCalled()
})

test.each(['throw', 'error event'])('reports a spawn failure via %s and removes the unused profile', async failure => {
  vi.useFakeTimers()
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner(null)
  const error = new Error('soffice.exe unavailable')
  if (failure === 'throw') spawnProcess.mockImplementation(() => { throw error })
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess })
  if (failure === 'error event') child.emit('error', error)
  await expect(pending).rejects.toBe(error)
  expect(readdirSync(root).filter(name => name.startsWith('libreoffice-profile-'))).toEqual([])
  expect(vi.getTimerCount()).toBe(0)
})

test.each(['missing', 'empty'])('rejects a successful exit with a %s PDF', async output => {
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess })
  if (output === 'empty') writeFileSync(join(root, 'deck.pdf'), '')
  child.emit('close', 0, null)
  await expect(pending).rejects.toThrow('LibreOffice produced no PDF')
})

test.each(['kill failure', 'no close'])('reports %s during timeout and leaves a potentially active profile alone', async failure => {
  vi.useFakeTimers()
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  const killTree = vi.fn(async () => { if (failure === 'kill failure') throw new Error('taskkill failed') })
  const outcome = convertPptxToPdf('deck.pptx', root, {
    runtimeRoot, spawnProcess, killTree, platform: 'win32', timeoutMs: 50, stopTimeoutMs: 20,
  }).catch(error => error as AggregateError)
  const profilePath = fileURLToPath(spawnProcess.mock.calls[0][1][3].slice('-env:UserInstallation='.length))
  await vi.advanceTimersByTimeAsync(70)
  const error = await outcome as AggregateError
  expect(error).toBeInstanceOf(AggregateError)
  expect(error.errors[0]).toMatchObject({ message: 'LibreOffice conversion timed out after 50 ms' })
  expect(error.errors[1]).toMatchObject({ message: failure === 'kill failure' ? 'taskkill failed' : 'LibreOffice did not exit after stop' })
  expect(existsSync(profilePath)).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
  child.emit('close', 1, null)
})
