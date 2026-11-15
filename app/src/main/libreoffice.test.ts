import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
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
    runtimeRoot: join(root, 'unavailable-runtime'), spawnProcess, appDataDirectory: root,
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
  await expect(convertPptxToPdf(pptxPath, workDir, { runtimeRoot, spawnProcess, appDataDirectory: root })).resolves.toBe(pdfPath.replaceAll('\\', '/'))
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
    expect(profileArgument).toContain('libreoffice-profile')
    profilePath = fileURLToPath(profileArgument.slice('-env:UserInstallation='.length))
    expect(profilePath).toBe(join(root, 'libreoffice-profile'))
    expect(existsSync(profilePath)).toBe(true)
    expect(readFileSync(join(profilePath, 'user', 'registrymodifications.xcu'), 'utf8')).toContain('<oor:items')
    queueMicrotask(() => {
      writeFileSync(pdfPath, '%PDF-1.7 converted deck')
      child.emit('close', 0, null)
    })
    return child
  })
  await expect(convertPptxToPdf(pptxPath, workDir, { runtimeRoot, spawnProcess, appDataDirectory: root })).resolves.toBe(pdfPath.replaceAll('\\', '/'))
  expect(spawnProcess).toHaveBeenCalledWith(executable, [
    '--headless', '--norestore', '--nolockcheck', expect.stringMatching(/^-env:UserInstallation=file:\/\/\//),
    '--convert-to', 'pdf', '--outdir', workDir.replaceAll('\\', '/'), pptxPath.replaceAll('\\', '/'),
  ], expect.objectContaining({ cwd: executable.slice(0, executable.lastIndexOf('/')), windowsHide: true, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }))
  expect(existsSync(profilePath)).toBe(true)
  expect(existsSync(pdfPath)).toBe(true)
})

test('disables printer discovery and default printer lookup in the soffice environment', async () => {
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  spawnProcess.mockImplementation(() => {
    queueMicrotask(() => {
      writeFileSync(join(root, 'deck.pdf'), '%PDF-1.7 converted deck')
      child.emit('close', 0, null)
    })
    return child
  })
  await convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess, appDataDirectory: root })
  expect(spawnProcess.mock.calls[0][2].env).toMatchObject({
    SAL_DISABLE_PRINTERLIST: '1',
    SAL_DISABLE_DEFAULTPRINTER: '1',
  })
})

test('writes LoadPrinter=false before launch and reuses the app data profile', async () => {
  const { root, runtimeRoot } = fixture()
  const appDataDirectory = join(root, 'app-data')
  const { child, spawnProcess } = fakeRunner()
  const settingPath = join(appDataDirectory, 'libreoffice-profile', 'user', 'registrymodifications.xcu')
  mkdirSync(join(appDataDirectory, 'libreoffice-profile', 'user'), { recursive: true })
  writeFileSync(settingPath, '<oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Common/Save/Document"><prop oor:name="LoadPrinter" oor:op="fuse"><value>true</value></prop></item><item oor:path="/org.openoffice.Office.Common/Other"><prop oor:name="KeepMe" oor:op="fuse"><value>yes</value></prop></item></oor:items>')
  let outputPdfPath = ''
  spawnProcess.mockImplementation((_command?: string, args?: string[]) => {
    const profilePath = fileURLToPath(args!.find(arg => arg.startsWith('-env:UserInstallation='))!.slice('-env:UserInstallation='.length))
    expect(profilePath).toBe(join(appDataDirectory, 'libreoffice-profile'))
    const settings = readFileSync(settingPath, 'utf8')
    expect(settings).toContain('oor:name="LoadPrinter"')
    expect(settings).toContain('oor:op="fuse"><value>false</value>')
    expect(settings).toContain('oor:name="KeepMe"')
    expect(settings).toContain('<value>yes</value>')
    queueMicrotask(() => {
      writeFileSync(outputPdfPath, '%PDF-1.7 converted deck')
      child.emit('close', 0, null)
    })
    return child
  })
  for (let i = 0; i < 2; i++) {
    outputPdfPath = join(root, `deck${i}.pdf`)
    await convertPptxToPdf(join(root, `deck${i}.pptx`), root, { runtimeRoot, spawnProcess, appDataDirectory })
    rmSync(join(root, `deck${i}.pdf`), { force: true })
  }
  expect(spawnProcess).toHaveBeenCalledTimes(2)
  expect(existsSync(join(appDataDirectory, 'libreoffice-profile'))).toBe(true)
})

test('serializes conversions that share the LibreOffice profile', async () => {
  const { root, runtimeRoot } = fixture()
  const first = fakeRunner().child
  const second = fakeRunner().child
  const children = [first, second]
  const spawnProcess = vi.fn((_command: string, args: string[]) => {
    const child = children[spawnProcess.mock.calls.length - 1]
    const inputPath = args.at(-1)!
    queueMicrotask(() => {
      writeFileSync(join(root, `${basename(inputPath, '.pptx')}.pdf`), '%PDF-1.7 converted deck')
    })
    return child
  })
  const firstConversion = convertPptxToPdf(join(root, 'first.pptx'), root, { runtimeRoot, spawnProcess, appDataDirectory: root })
  const secondConversion = convertPptxToPdf(join(root, 'second.pptx'), root, { runtimeRoot, spawnProcess, appDataDirectory: root })
  expect(spawnProcess).toHaveBeenCalledTimes(1)
  await Promise.resolve()
  first.emit('close', 0, null)
  await firstConversion
  expect(spawnProcess).toHaveBeenCalledTimes(2)
  second.emit('close', 0, null)
  await secondConversion
})

test('recreates a profile after a failed LibreOffice process', async () => {
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  const profilePath = join(root, 'libreoffice-profile')
  mkdirSync(profilePath, { recursive: true })
  writeFileSync(join(profilePath, '.citadex-in-progress'), 'left by the interrupted conversion')
  spawnProcess.mockImplementation(() => {
    expect(readFileSync(join(profilePath, '.citadex-in-progress'), 'utf8')).toBe('')
    expect(existsSync(join(profilePath, 'user', 'registrymodifications.xcu'))).toBe(true)
    return child
  })
  const failedConversion = convertPptxToPdf('failed.pptx', root, { runtimeRoot, spawnProcess, appDataDirectory: root })
  child.emit('close', 1, null)
  await expect(failedConversion).rejects.toThrow('LibreOffice exited (1)')
  expect(existsSync(profilePath)).toBe(false)
  spawnProcess.mockImplementation(() => {
    expect(existsSync(join(profilePath, 'user', 'registrymodifications.xcu'))).toBe(true)
    queueMicrotask(() => {
      writeFileSync(join(root, 'retry.pdf'), '%PDF-1.7 converted deck')
      child.emit('close', 0, null)
    })
    return child
  })
  await expect(convertPptxToPdf('retry.pptx', root, { runtimeRoot, spawnProcess, appDataDirectory: root })).resolves.toBe(join(root, 'retry.pdf').replaceAll('\\', '/'))
})

test('times out by killing the Windows process tree and waits for confirmed exit', async () => {
  vi.useFakeTimers()
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  const killTree = vi.fn(async () => {})
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess, appDataDirectory: root, timeoutMs: 50, killTree, platform: 'win32' })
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
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess, appDataDirectory: root, signal: controller.signal, killTree, platform: 'win32' })
  let finished = false
  const outcome = pending.catch(error => { finished = true; return error as Error })
  const profilePath = join(root, 'libreoffice-profile')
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
    runtimeRoot: join(root, 'missing-runtime'), spawnProcess, appDataDirectory: root, signal: AbortSignal.abort(),
  })).rejects.toMatchObject({ name: 'AbortError' })
  expect(spawnProcess).not.toHaveBeenCalled()
  expect(existsSync(join(root, 'job'))).toBe(false)
})

test('reports unsuccessful exits with bounded stderr instead of returning a PDF', async () => {
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess, appDataDirectory: root })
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
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess, appDataDirectory: root })
  child.emit('close', 0, null)
  await expect(pending).rejects.toThrow('LibreOffice produced no PDF')
})

test('rejects a non-PPTX input before touching a PDF in the work folder', async () => {
  const { root, runtimeRoot } = fixture()
  const { spawnProcess } = fakeRunner()
  const pdfPath = join(root, 'deck.pdf')
  writeFileSync(pdfPath, '%PDF-1.7 input')
  await expect(convertPptxToPdf(pdfPath, root, { runtimeRoot, spawnProcess, appDataDirectory: root })).rejects.toThrow('PPTX')
  expect(existsSync(pdfPath)).toBe(true)
  expect(spawnProcess).not.toHaveBeenCalled()
})

test.each(['throw', 'error event'])('reports a spawn failure via %s and removes the unused profile', async failure => {
  vi.useFakeTimers()
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner(null)
  const error = new Error('soffice.exe unavailable')
  if (failure === 'throw') spawnProcess.mockImplementation(() => { throw error })
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess, appDataDirectory: root })
  if (failure === 'error event') child.emit('error', error)
  await expect(pending).rejects.toBe(error)
  expect(existsSync(join(root, 'libreoffice-profile'))).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
})

test.each(['missing', 'empty'])('rejects a successful exit with a %s PDF', async output => {
  const { root, runtimeRoot } = fixture()
  const { child, spawnProcess } = fakeRunner()
  const pending = convertPptxToPdf('deck.pptx', root, { runtimeRoot, spawnProcess, appDataDirectory: root })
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
    runtimeRoot, spawnProcess, appDataDirectory: root, killTree, platform: 'win32', timeoutMs: 50, stopTimeoutMs: 20,
  }).catch(error => error as AggregateError)
  const profilePath = join(root, 'libreoffice-profile')
  await vi.advanceTimersByTimeAsync(70)
  const error = await outcome as AggregateError
  expect(error).toBeInstanceOf(AggregateError)
  expect(error.errors[0]).toMatchObject({ message: 'LibreOffice conversion timed out after 50 ms' })
  expect(error.errors[1]).toMatchObject({ message: failure === 'kill failure' ? 'taskkill failed' : 'LibreOffice did not exit after stop' })
  expect(existsSync(profilePath)).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
  child.emit('close', 1, null)
})
