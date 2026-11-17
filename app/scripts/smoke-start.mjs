// Starts the built app hidden with throwaway data and fails if it cannot load.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const timeoutMs = 60_000
const electron = createRequire(import.meta.url)('electron')
const userData = mkdtempSync(join(tmpdir(), 'citadex-smoke-'))
const env = { ...process.env, CITADEX_SMOKE: '1', CITADEX_SMOKE_USERDATA: userData }
delete env.ELECTRON_RUN_AS_NODE
delete env.ELECTRON_RENDERER_URL

const started = Date.now()
let output = ''
const child = spawn(electron, ['.'], { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
const collect = chunk => { output += chunk }
child.stdout.on('data', collect)
child.stderr.on('data', collect)

function finish(ok, message) {
  clearTimeout(timer)
  child.kill()
  try { rmSync(userData, { recursive: true, force: true }) } catch { /* temp folder, best effort */ }
  const seconds = ((Date.now() - started) / 1000).toFixed(1)
  if (ok) console.log(`smoke-start: OK in ${seconds}s`)
  else console.error(`smoke-start: FAILED after ${seconds}s: ${message}`)
  process.exit(ok ? 0 : 1)
}

const timer = setTimeout(() => finish(false, `timed out after ${timeoutMs / 1000}s\n${output.slice(-1500)}`), timeoutMs)
child.on('error', error => finish(false, error.message))
child.on('exit', code => {
  if (code === 0 && output.includes('CITADEX_SMOKE_OK')) finish(true)
  else finish(false, `exit ${code}\n${output.slice(-1500)}`)
})
