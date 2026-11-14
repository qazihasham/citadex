import { PassThrough } from 'node:stream'
import { ChildProcess } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { enrichPdf } from './docling'
import { deferred } from './engine-deferred'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

function fixture() {
  const outDir = mkdtempSync(join(tmpdir(), 'citadex-enrichment-'))
  directories.push(outDir)
  const child = new ChildProcess()
  const stdout = new PassThrough()
  child.stdout = stdout
  const kill = vi.spyOn(child, 'kill').mockReturnValue(true)
  const spawnProcess = vi.fn(() => child)
  return { outDir, child, stdout, kill, spawnProcess }
}

test('enrichPdf reads split UTF-8 progress lines and resolves the completed enrichment JSON', async () => {
  const { outDir, child, stdout, spawnProcess } = fixture()
  const onProgress = vi.fn()
  const result = { equations: [{ page: 1, latex: '\\mu', text: 'Mean' }], tableRows: [], codeListings: [{ page: 2, text: 'let x = 1', language: 'javascript', lineNumbers: [1] }], figures: [] }
  const pending = enrichPdf('C:/source.pdf', outDir, { onProgress, spawnProcess, projectDirectory: 'C:/parse', artifactsPath: 'C:/models' })
  const line = Buffer.from('{"step":"equations"}\r\n{"step":"tables"}\n{"step":"code"}\n{"step":"figures","done":1,"total":1}\n{"step":"done"}')
  stdout.write(line.subarray(0, 12))
  stdout.write(line.subarray(12))
  writeFileSync(join(outDir, 'enrichment.json'), JSON.stringify(result))
  child.emit('close', 0)
  await expect(pending).resolves.toEqual(result)
  expect(onProgress.mock.calls.map(([event]) => event)).toEqual([
    { step: 'equations' }, { step: 'tables' }, { step: 'code' }, { step: 'figures', done: 1, total: 1 }, { step: 'done' },
  ])
  expect(spawnProcess).toHaveBeenCalledWith('uv', ['run', '--project', 'C:/parse', 'parse', 'enrich', 'C:/source.pdf', outDir, '--artifacts-path', 'C:/models'], expect.objectContaining({
    stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    env: expect.objectContaining({ HF_HUB_OFFLINE: '1', DOCLING_ARTIFACTS_PATH: 'C:/models' }),
  }))
})

test('enrichPdf aborts the Windows process tree, waits for termination and ignores later output', async () => {
  const { outDir, child, stdout, kill, spawnProcess } = fixture()
  Object.defineProperty(child, 'pid', { value: 42 })
  const terminated = deferred<void>()
  const killTree = vi.fn(() => terminated.promise)
  const controller = new AbortController()
  const onProgress = vi.fn()
  const pending = enrichPdf('source.pdf', outDir, { signal: controller.signal, onProgress, spawnProcess, killTree })
  let finished = false
  void pending.catch(() => { finished = true })
  const outcome = pending.catch(error => error as Error)
  controller.abort()
  stdout.write('{"step":"done"}\n')
  await Promise.resolve()
  expect(killTree).toHaveBeenCalledExactlyOnceWith(42)
  expect(finished).toBe(false)
  child.emit('close', null)
  await Promise.resolve()
  expect(finished).toBe(false)
  terminated.resolve()
  expect(await outcome).toMatchObject({ name: 'AbortError' })
  expect(kill).not.toHaveBeenCalled()
  expect(onProgress).not.toHaveBeenCalled()
})

test('enrichPdf does not spawn when the signal is already aborted', async () => {
  const { outDir, spawnProcess } = fixture()
  await expect(enrichPdf('source.pdf', outDir, { spawnProcess, signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' })
  expect(spawnProcess).not.toHaveBeenCalled()
})

test('enrichPdf rejects spawn errors and unsuccessful exits instead of reading stale JSON', async () => {
  const first = fixture()
  const spawnFailure = enrichPdf('source.pdf', first.outDir, { spawnProcess: first.spawnProcess })
  first.child.emit('error', new Error('uv unavailable'))
  await expect(spawnFailure).rejects.toThrow('uv unavailable')
  const second = fixture()
  writeFileSync(join(second.outDir, 'enrichment.json'), '{"equations":[],"tableRows":[],"figures":[]}')
  const exitFailure = enrichPdf('source.pdf', second.outDir, { spawnProcess: second.spawnProcess })
  second.child.emit('close', 1)
  await expect(exitFailure).rejects.toThrow('Docling enrichment exited with code 1')
})

test('enrichPdf ignores non-progress stdout and resolves the enrichment JSON', async () => {
  const { outDir, child, stdout, kill, spawnProcess } = fixture()
  const onProgress = vi.fn()
  const result = { equations: [{ page: 1, latex: '\\mu', text: 'Mean' }], tableRows: [], figures: [] }
  const pending = enrichPdf('source.pdf', outDir, { spawnProcess, onProgress })
  stdout.write('1234 some text\n{"step":"equations"}\n')
  writeFileSync(join(outDir, 'enrichment.json'), JSON.stringify(result))
  child.emit('close', 0)
  await expect(pending).resolves.toEqual(result)
  expect(onProgress).toHaveBeenCalledExactlyOnceWith({ step: 'equations' })
  expect(kill).not.toHaveBeenCalled()
})
