---
id: CIT-24
title: "M0 · Docling equations as LaTeX, figures at full resolution, timings on real papers"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-11]
blocks: [CIT-12, CIT-71]
related: [CIT-54, CIT-86, CIT-92]
duplicate_of: null
created: 2026-11-07T23:50:45Z
started: 2026-11-08T21:56:02Z
completed: 2026-11-08T22:48:58Z
canceled: null
updated: 2026-11-08T23:33:10Z
---

# M0 · Docling equations as LaTeX, figures at full resolution, timings on real papers

## Goal

Add equation (LaTeX) and figure extraction to CIT-11's parser, then measure the cost on the owner's real papers. That cost sizes the M1.5 PDF work.

## Facts (check against the installed Docling version)

* Docling PDF pipeline options: `do_formula_enrichment=True` (equations as LaTeX), `generate_picture_images=True` with `images_scale` (2.0 or more for full resolution). Use pypdfium2 for crops if Docling's images are too small.
* Owner papers go in `fixtures/private/` (gitignored), with at least one figure-heavy PDF and one with equations. Claude reminds the owner before this ticket runs.

## Acceptance criteria

- [ ] `uv run parse <folder> <outDir> --formulas --figures` additionally writes equations as LaTeX in the Markdown and JSON, and every PDF figure as a PNG with page number, bounding box and caption (if found).
- [ ] `uv run parse-bench fixtures/private <outDir>` records per file: pages, wall time with and without formula enrichment, peak RAM, figures found, equations found. It writes `spikes/results/parse-bench-<date>.json` and `.md`.
- [ ] Tests cover the new flags on a small generated PDF with one equation and one image. `uv run pytest -q` passes.
- [ ] Show the test output and the bench table.

## Out of scope

Figure descriptions by the LLM; OCR.

## Comments

### 2026-11-08T22:03:10Z · Muhammad Hasham Qazi

**Review round 1: sent back.** Model gpt-6-luna, effort high.

Codex built the `--formulas` and `--figures` flags and `parse-bench`, but stopped after a generated test PDF produced no formula block, twice. Problems sent back:
1. A synthetic PDF isn't a fair test, because Docling's layout model labels formulas on real typeset pages. Use one page cut from a committed CC BY paper in `fixtures/golden/` that has an equation and a figure.
2. Run the full suite and the bench on the owner's files in `fixtures/private/`: 13 PDF, 3 PPTX, 3 XLSX, 1 DOCX, and 2 CSV that should be skipped.

### 2026-11-08T22:48:57Z · Muhammad Hasham Qazi

Review passed. `parse --formulas --figures` writes equations as LaTeX and every PDF figure as a PNG with page, bounding box and caption. `parse-bench` ran over all 20 supported owner files (2 CSVs skipped). `uv run pytest -q`: 26 passed. The test fixture is a real CC BY page with Equation 1 and Figure 1 instead of a generated PDF, because Docling found no formula on the synthetic one.

Numbers are in `docs/benchmarks/M0.md` › Parsing:
- PDFs: mean 22.6 s (about 1.3 s per page).
- Equation enrichment: about 45 s per equation (686 s on a 30-page paper with 15).
- Peak RAM: up to 3.8 GB.

Consequence for M1: equations can't sit on the import path, and 30 papers read one at a time take about 11 minutes.

Model: gpt-6-luna, effort high (plus one resume fix round). Commit: a499a7b.
