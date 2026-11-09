---
id: CIT-66
title: "M1 · First-run Setup: storage folders, hardware and model checks, engine self-tests"
status: Done
labels: [Feature, pipeline, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-63]
blocks: [CIT-70, CIT-71]
related: []
duplicate_of: null
created: 2026-11-08T22:16:43Z
started: 2026-11-09T10:24:32Z
completed: 2026-11-09T10:52:38Z
canceled: null
updated: 2026-11-09T10:52:38Z
---

# M1 · First-run Setup: storage folders, hardware and model checks, engine self-tests

## What to build

On first launch, a Setup screen in four steps:

1. Choose the storage folder on D: (default `D:\Citadex`).
2. Confirm the app-data and models folder on C: (default `C:\Citadex`).
3. Check the GPU, VRAM, free disk space, and every model file against `models/MANIFEST.md` (path and size).
4. Run a few-second self-test of each engine: llama-server, audiocpp_cli and the Docling sidecar.

Each check is a SetupCheck row with a fix when it fails. Setup saves the paths as settings, can be re-run from Settings, and never downloads anything.

## Acceptance criteria

- [ ] The Setup module returns a list of checks, each with a status, detail and fix. Probes (GPU, disk, files, engines) are injectable, so tests use fakes. Reuse the existing GPU memory reader.
- [ ] First launch shows Setup. When it passes, the app goes to Home. "Run Setup again" sits in Settings.
- [ ] Screen tests use a fake bridge, and `npm run check` passes.
- [ ] (Reviewer) A real run on the owner's machine shows every check, and missing or moved models are reported with their paths.

## Comments

### 2026-11-09T10:52:37Z · Muhammad Hasham Qazi

**Review: passed after two fix rounds.** Model: gpt-6-luna, effort high (one run plus one resume), and one `--ephemeral` medium fix.

Problems found in the real run on the owner's machine:
1. The audio.cpp self-test failed although the engine works (`cufft64_11.dll` not found, exit 127). Setup didn't put the engine's `cudart-runtime` folder on PATH the way the engine launcher does. That PATH logic is now one helper in `engine-process.ts`, used by both, with a test.
2. Disk space showed raw bytes. It now shows whole GB: "C: 458 GB free · D: 575 GB free".
3. The model-files check said "N of 5 files checked" and ran the missing paths together with semicolons. It now says "N of 5 found" and lists one problem per line. The SetupCheck spec is updated to match.

Real run (dev app, owner's machine):
- On first launch Setup appears.
- Every check passes: GPU 12,282 MiB, disk, 5 of 5 models in `C:\Citadex\models` (copied there from D:, sizes verified), and the llama-server, audio.cpp and Docling self-tests.
- With the models folder set to a wrong path, each missing file is listed with its full path.
- Finish Setup saves `setup.completedAt`, `storage.root`, `models.folder`, the chat and embedding model paths and the llama-server path, then goes to Home.

Screenshots: `C:\Citadex\spike-work\screens\setup-*-cit66.png`.

`npm run check`: 510 tests pass.

Commits: 7af0cca, plus a spec commit.

Found while reviewing (not this ticket): Home's Notebook cards always say "0 sources" (hard-coded in `Home.tsx`). Filed separately.
