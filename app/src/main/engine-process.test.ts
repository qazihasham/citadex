import { ChildProcess } from 'node:child_process'
import { PassThrough } from 'node:stream'
import { expect, test, vi } from 'vitest'
import { EngineProcess } from './engine-process'

function fakeChild(): ChildProcess {
  const child = new ChildProcess()
  Object.defineProperty(child, 'pid', { value: 42 })
  child.stderr = new PassThrough()
  child.stdout = new PassThrough()
  return child
}

test('starts a hidden out-of-process engine with its runtime DLL paths and reports a crash', async () => {
  const child = fakeChild()
  const spawnProcess = vi.fn(() => {
    queueMicrotask(() => child.emit('spawn'))
    return child
  })
  const engine = new EngineProcess({ spawnProcess })
  await engine.start('C:/runtime/llama-server.exe', ['-m', 'D:/model.gguf'])
  expect(engine.isRunning()).toBe(true)
  expect(spawnProcess.mock.calls[0]).toEqual([
    'C:/runtime/llama-server.exe', ['-m', 'D:/model.gguf'],
    expect.objectContaining({
      cwd: 'C:/runtime', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: expect.objectContaining({
        [Object.keys(process.env).find((key) => key.toLowerCase() === 'path') ?? 'PATH']:
          expect.stringContaining('C:/runtime/cudart-runtime'),
      }),
    }),
  ])
  child.stderr?.emit('data', 'CUDA failure')
  child.emit('close', 7, null)
  expect(engine.isRunning()).toBe(false)
  expect((await engine.exited).message).toContain('CUDA failure')
  await engine.stop()
})

test('stops the Windows process tree and waits for confirmed process exit', async () => {
  const child = fakeChild()
  const killTree = vi.fn(async () => {})
  const engine = new EngineProcess({
    platform: 'win32', killTree,
    spawnProcess: () => { queueMicrotask(() => child.emit('spawn')); return child },
  })
  await engine.start('C:/runtime/llama-server.exe', [])
  let finished = false
  const stopped = engine.stop().then(() => { finished = true })
  await new Promise<void>((resolve) => setImmediate(resolve))
  expect(killTree).toHaveBeenCalledWith(42)
  expect(finished).toBe(false)
  child.emit('close', 1, null)
  await stopped
  expect(engine.isRunning()).toBe(false)
  await engine.stop()
  expect(killTree).toHaveBeenCalledTimes(1)
})
