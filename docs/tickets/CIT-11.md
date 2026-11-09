---
id: CIT-11
title: "M0 · Docling sidecar: parse the four file types with page numbers, offline"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-5]
blocks: [CIT-12, CIT-13, CIT-24]
related: []
duplicate_of: null
created: 2026-11-07T20:44:59Z
started: 2026-11-08T01:24:06Z
completed: 2026-11-08T01:42:07Z
canceled: null
updated: 2026-11-08T01:42:07Z
---

# M0 · Docling sidecar: parse the four file types with page numbers, offline

## Goal

Set up the small Python sidecar and show Docling on CPU turns PDF, DOCX, PPTX and XLSX into structured text with page, slide or sheet numbers, fully offline.

## Facts (check against the installed Docling version)

* Python 3.11 and uv 0.9.4 are installed. CPU-only PyTorch comes from the index `https://download.pytorch.org/whl/cpu`. In `pyproject.toml`, declare it as a `[[tool.uv.index]]` named `pytorch-cpu` with `explicit = true`, and route `torch` (and `torchvision` if pulled in) to it via `[tool.uv.sources]`. No CUDA PyTorch.
* Docling downloads its layout and table models from Hugging Face on first use. Pre-fetch them once (`docling-tools models download`) into a cache under `C:\Citadex\docling-models` and point the converter at it (`artifacts_path`), then run with `HF_HUB_OFFLINE=1`.
* Licences must be on the allowed list in `docs/VISION.md` (Apache-2.0, MIT, BSD, ISC, OFL, public domain).

## Acceptance criteria

- [ ] `spikes/parse/` is a uv project (`pyproject.toml` + `uv.lock`) with CPU-only `torch` and `docling`. `uv run python -c "import torch; print(torch.cuda.is_available())"` prints `False`.
- [ ] `uv run parse <folder> <outDir>` writes per file: Markdown and JSON where every block carries its page (PDF), slide (PPTX) or sheet (XLSX) number, with tables kept as tables. Formula enrichment and figure export are off here (CIT-24).
- [ ] Tests (pytest) on fixtures generated in the test (python-docx, python-pptx, openpyxl): one DOCX with a heading and a table, one PPTX with 2 slides, one XLSX with 2 sheets, each parsed with the right numbering. `uv run pytest -q` passes.
- [ ] A run with `HF_HUB_OFFLINE=1` on the generated fixtures succeeds, proving the model cache works offline.
- [ ] The result lists every installed package with its licence. Show the test output and the offline run.

## Out of scope

Equations, figures, timings on real papers (CIT-24); chunking and embeddings.

## Comments

### 2026-11-08T01:42:06Z · Muhammad Hasham Qazi

Review passed. One owner decision is open (licences).

- **Implementer:** Codex `gpt-6-luna` high, three resumes:
  1. Norton TLS: uv needs `SSL_CERT_FILE` set to the Norton CA bundle.
  2. `exec resume` dropped `--add-dir`; it is now passed as `-c sandbox_workspace_write.writable_roots=['C:\Citadex']` (CLAUDE.md updated).
- **Checks (Claude):** `uv run pytest -q` 21 passed; `torch.cuda.is_available()` False; Node suite 80/80. The offline run (`HF_HUB_OFFLINE=1`) parsed all 4 generated fixtures with correct numbering. Models are prefetched to `C:\Citadex\docling-models` (669 MB); the uv cache at `C:\Citadex\uv-cache` is 1.2 GB.
- **Limitation:** DOCX has no page numbers without rendering, so its blocks are labelled `document`. This is noted in the README.
- **Licence audit:** 109 packages, 10 flagged. Not on the `docs/VISION.md` allowed list: MPL-2.0 (certifi, tqdm) and PSF (defusedxml, pywin32, typing_extensions). The rest are permissive variants. Recorded under "Waiting for the owner" in `docs/MODELS.md`.
