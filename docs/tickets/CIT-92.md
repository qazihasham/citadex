---
id: CIT-92
title: "M1.5 · Enrichment in the parse sidecar: equations, table rows, figures"
status: Done
labels: [Feature, pipeline]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-71]
blocks: [CIT-98, CIT-150]
related: [CIT-24]
duplicate_of: null
created: 2026-11-08T23:33:10Z
started: 2026-11-10T09:18:57Z
completed: 2026-11-10T09:45:35Z
canceled: null
updated: 2026-11-10T09:45:35Z
---

# M1.5 · Enrichment in the parse sidecar: equations, table rows, figures

## Goal

Add a separate `enrich` operation to the Docling sidecar. For one PDF it returns equations as LaTeX, tables as row passages, and figure images with captions, reporting progress as it goes. The fast read that makes a Source Ready stays unchanged.

## Facts

* **The sidecar:** the Python project in `spikes/parse/` (package `citadex_parse`, CLI `parse` in `cli.py`, logic in `parser.py`).
  * The app runs it as `uv run --project <spikes/parse> parse <in> <out> --artifacts-path C:/Citadex/docling-models` (`app/src/main/docling.ts`, `buildDoclingCommand`, line 50; wired in `main/index.ts` line 97).
  * Today it runs with `stdio: 'ignore'`.
* **Prior art (CIT-24):** `parse_directory(..., formulas=True, figures=True)` in `parser.py` (lines 69–145) already does the work:
  * equations via `do_formula_enrichment`;
  * figure PNGs at `images_scale=2.0`, named `figure-NNN-page-P.png`, with captions;
  * tables as structured cells (`TableItem.data`).

  Reuse it; don't rewrite it.
* **Models (offline):** `C:/Citadex/docling-models` already holds `docling-project--CodeFormulaV2` and the layout and tableformer models. Never download at run time (`HF_HUB_OFFLINE=1`, as `buildDoclingCommand` sets).
* **New CLI subcommand:** `uv run parse enrich <pdf> <out-dir> --artifacts-path <models>`. It writes `<out-dir>/enrichment.json`:

      { "equations": [{ "page": 5, "latex": "...", "text": "<the passage text around it>" }],
        "tableRows": [{ "page": 7, "table": 2, "row": 3, "header": ["Model", "Accuracy"], "cells": ["CNN", "98%"], "text": "Model: CNN; Accuracy: 98%" }],
        "figures": [{ "page": 4, "bbox": [l, t, r, b], "caption": "Figure 1. ...", "image": "figure-001-page-4.png" }] }

  It also writes the PNGs into `<out-dir>`.
* **Progress:** one JSON line per step on stdout, e.g. `{"step":"equations"}`, `{"step":"tables"}`, `{"step":"figures","done":3,"total":12}`, and finally `{"step":"done"}`.
* **Cancel:** the main process kills the process. The Python side must leave no partial `enrichment.json`: write it to a temp name, then rename.
* **Main-process contract** (`app/src/main/docling.ts`): `enrichPdf(pdfPath, outDir, { onProgress, signal })` resolves to the parsed `enrichment.json`.
  * It spawns the subcommand with stdout piped, parses the progress lines, and kills the child on `signal` abort.
  * Use a small injectable spawn so the contract test can fake the process.
  * Remember that tree-kill (`taskkill /T`) times out in the sandbox. Kill the direct child only, and mark any real-process test as one the reviewer runs.
* **Fixture:** `spikes/parse/tests/fixtures/fbioe-13-1659002-page-5.pdf` (CC BY, Frontiers) has Equation 1 and Figure 1. Add a page with a table from the same paper if needed, keeping it CC BY and small.

## Acceptance criteria

- [x] Python tests (`uv run pytest` in `spikes/parse`) on the fixture page check:
  * Equation 1's LaTeX (non-empty, contains a recognisable symbol from it)
  * a figure record with page, bbox and caption
  * a table row with its header (if the fixture has a table)
  * the progress lines in order
  * no `enrichment.json` left after a simulated cancel
- [x] Main-process contract tests (fake spawn) cover `enrichPdf`: parsing progress, resolving the JSON, and aborting.
- [x] `npm run check` passes (from `app/`).
- [x] (Reviewer) A real run on the Frontiers golden PDF: its counts and time go in `docs/benchmarks/M1.md`.

## Out of scope

The job, re-indexing and UI (CIT-98). Figure descriptions (CIT-104).

## Notes for the implementer

Run Python with `uv run` from `spikes/parse`; don't install packages globally. If a Python dependency is missing offline, stop and report it.

## Comments

None.

### 2026-11-10T09:45:35Z · Muhammad Hasham Qazi

**Passed after two fix rounds.** gpt-6.1-sol, effort high (one run plus two resumes).

1. Codex had skipped the real-model tests, reading "never download" as "never run the models". Told it the local models are allowed.
2. The figure caption was empty. Diagnosed in review: Docling nests the caption as a child of the picture, which `iterate_items()` skips without `traverse_pictures=True`. Codex now resolves picture children, with a nearest-caption fallback after that.

Checks:
* Full Python suite (real models): 43 passed.
* `npm run check`: 943 passed.
* Real run on the Frontiers golden PDF: 68 s; 1 equation, 47 table rows and 13 figures. Numbers and quality notes (logo figures, label-only captions, LaTeX residue) are in `docs/benchmarks/M1.md` for CIT-98 and CIT-104.
* A "Windows fatal exception: access violation" diagnostic from Docling appears in the pytest output, but every test passes and the CLI exits 0.
