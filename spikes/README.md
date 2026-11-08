# Spikes

Throwaway M0 workspace: measurement code that proves the models fit, run fast enough and sound good, before any app exists. See `docs/ROADMAP.md` (M0). Nothing here is promised to survive into the app, but the helpers are kept small and reusable.

## Setup

1. `npm install`
2. Copy `config.example.json` to `config.json` (gitignored) and check the three paths:
   - `modelsDir` — models under test. Must already exist.
   - `runtimesDir` — engines are installed here, on C: (`docs/adr/0003`). Created if missing.
   - `workDir` — spike scratch space on C:. Created if missing.

## Commands

- `npm test` — vitest suite
- `npm run typecheck` — `tsc --noEmit`
- `npm run smoke:vram` — sample idle VRAM for 3 seconds and record a result

## Install engines

From `spikes/`, run `npm run engines:install` to download the engines pinned in `spikes/src/engines.ts` to `runtimesDir`, verify their SHA-256 digests, unzip them and write `runtimes.lock.json`. It is safe to re-run. To update an engine, edit its pin in `spikes/src/engines.ts`.

Norton intercepts HTTPS on this machine. If downloads fail with a TLS error, set this environment variable in PowerShell before running the command again:

```powershell
$env:NODE_EXTRA_CA_CERTS = 'D:\Desktop\Local NotebookLM\models\_tools\ca-bundle-norton.pem'
```

## Results

`writeResult()` writes `results/<spikeName>-<YYYY-MM-DD>.json` plus a matching `.md` table with the date, GPU name and driver, so every result is reproducible. Rerunning a spike on the same day overwrites that day's files. Result files are small and committed as M0 evidence; everything large stays on C: outside the repo.

## Helpers

- `src/config.ts` — `loadConfig()`
- `src/proc.ts` — `run()` (timeout, exit code, stdout, stderr, wall time), `waitForHttp()`
- `src/vram.ts` — `VramSampler` (baseline, peak, peak minus baseline in MiB, polled every 200 ms), `queryMemoryUsedMiB()`
- `src/results.ts` — `queryGpuInfo()`, `writeResult()`
