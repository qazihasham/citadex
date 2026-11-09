---
id: CIT-6
title: "M0 · Download, pin and verify the three engines"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-5]
blocks: [CIT-8, CIT-9, CIT-15, CIT-16, CIT-17]
related: []
duplicate_of: null
created: 2026-11-07T20:44:07Z
started: 2026-11-07T21:31:27Z
completed: 2026-11-08T00:22:46Z
canceled: null
updated: 2026-11-08T00:22:46Z
---

# M0 · Download, pin and verify the three engines

## Goal

Install pinned Windows CUDA builds of llama.cpp, audio.cpp and stable-diffusion.cpp on C:, checked against their published SHA-256 digests. Running models is split out into CIT-15, CIT-16 and CIT-17.

## State (from the stopped OpenCode run, uncommitted)

`spikes/src/` already has `cuda.ts`, `download.ts`, `engines.ts`, `lockfile.ts` and `server.ts`, with tests; all 60 tests pass. Review them and finish them; don't start over.

## Pinned assets (looked up 2026-11-08)

The driver reports **CUDA 13.2**, so pick only builds with a CUDA version ≤ the driver's. That means CUDA 12.x everywhere.

| Engine | Tag | Main zip | cudart zip |
| -- | -- | -- | -- |
| llama.cpp | `b12192` | `llama-b12192-bin-win-cuda-12.4-x64.zip` (sha256 `eee3b2516db422259100644e20776106c89cc44910e2cb19b32d8a37ef114693`) | `cudart-llama-bin-win-cuda-12.4-x64.zip` (sha256 `8c79a9b226de4b3cacfd1f83d24f962d0773be79f1e7b75c6af4ded7e32ae1d6`) |
| audio.cpp | `v0.9.4` | `audio-v0.9.4-bin-windows-x64-cuda12.4.zip` (sha256 `e85d829e121a424a960d9ad293536b7ada74ea845b1c12fcf2991ec09a224d1e`) | `audio-v0.9.4-cudart-windows-x64-cuda12.4.zip` (sha256 `efb58667b95bcb32e89ddf87811664e6ffdced3fe7015ddcc077599ed5f44bb2`) |
| stable-diffusion.cpp | `master-1056-9234ad8` | `sd-master-9234ad8-bin-win-cuda12-x64.zip` (sha256 `150edbf5295eb229683f0f5d2ee657aaa90d4ae96c73816329bb5075eeed5171`) | `cudart-sd-bin-win-cu12-x64.zip` (sha256 `fe20366827d357c00797eebb58244dddab7fd9a348d70090c3871004c320f38d`) |

URLs: `https://github.com/<repo>/releases/download/<tag>/<asset>`, with repos `ggml-org/llama.cpp`, `0xShug0/audio.cpp` and `leejet/stable-diffusion.cpp`.

## Fixes needed in the existing code

1. `pickCudaVariant` compares only the major version, so it would choose llama.cpp's CUDA 13.5 build on a 13.2 driver. Require variant ≤ driver version (major, then minor).
2. llama.cpp's "latest" release (`v0.9.0`) has no binaries; builds live in `bNNNN` releases. Pin the tags above in the spec instead of resolving "newest" at run time. Updating a pin is a deliberate edit.
3. stable-diffusion.cpp's binary is `sd-cli.exe` (per its `docs/z_image.md`), not `sd.exe`. audio.cpp's CLI is `audiocpp_cli.exe`. After unzipping, verify the expected executable exists.

## Acceptance criteria

- [ ] `npm run engines:install` downloads the six zips above to `<runtimesDir>/<engine>/<tag>/`, verifies each SHA-256 against the table, and unzips them. A second run skips anything already present and verified.
- [ ] `spikes/runtimes.lock.json` records repo, tag, asset names, URLs, SHA-256 and the chosen CUDA version for each engine.
- [ ] After install, each engine's executable runs with `--help` (or `--version`) and exits 0. This is reported in the output.
- [ ] `npm test` passes, with tests covering the three fixes.

## Out of scope

Loading any model (CIT-15, CIT-16, CIT-17).

## Comments

### 2026-11-08T00:22:45Z · Muhammad Hasham Qazi

Review passed.

- **Implementer:** OpenCode GLM-5.3 wrote the first helpers (stopped at the usage limit), then Codex `gpt-6-luna`, effort high, finished them (about 73K tokens) plus one README fix round (135K tokens, because it resumed the full session).
- **Sandbox:** in Codex's default (unelevated) Windows sandbox, `spawn` gives EPERM, so Codex could not run the install or 9 tests. Claude ran them outside it.
- **Checks (Claude):** typecheck clean; 62/62 tests pass. `engines:install` downloaded all six zips, verified every GitHub SHA-256 digest, unzipped them, and each exe passed `--help`. A second run reported "already installed and verified" for all three. `runtimes.lock.json` records repo, tag, assets, URLs, SHA-256 and CUDA chosen (12.4/12) vs driver (13.2).
- **Follow-up for the M1 installer:** the downloaded zips (about 2.6 GB) are kept beside the extracted engines because the skip check hashes them. Runtimes take 6.9 GB on C: against an estimated 3–4 GB in `docs/adr/0003`.

Commit: `103a4ba`
