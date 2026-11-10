# Offline parsing spike (CIT-11)

Python 3.11 and uv; run commands from this directory. On this machine Norton
intercepts HTTPS. Set both variables before **every uv command**:

```powershell
$env:UV_CACHE_DIR = 'C:\Citadex\uv-cache'
$env:SSL_CERT_FILE = 'D:\Desktop\Local NotebookLM\models\_tools\ca-bundle-norton.pem'
uv run pytest -q
uv run python -c "import torch; print(torch.cuda.is_available())"
uv run licences
```

The CA bundle contains certifi's certificates plus the Norton root. Do not use
`--native-tls`. Before the one-time model prefetch, also set
`REQUESTS_CA_BUNDLE` to the same CA bundle path:

```powershell
$env:REQUESTS_CA_BUNDLE = $env:SSL_CERT_FILE
$env:HF_HOME = 'C:\Citadex\hf-cache'
$env:HF_HUB_DISABLE_PROGRESS_BARS = '1'
uv run docling-tools models download layout tableformer --output-dir C:\Citadex\docling-models --quiet
```

Layout/table models are needed by default. For equation enrichment, prefetch
the formula model once with network access:

```powershell
uv run docling-tools models download code_formula --output-dir C:/Citadex/docling-models --quiet
```

Picture export uses the layout model; it does not need a picture classifier or
description model. OCR and code enrichment remain off. Parsing uses CPU inference
and the prefetched models offline:

```powershell
$env:HF_HUB_OFFLINE = '1'
uv run parse C:\Citadex\spike-work\cit-11-input C:\Citadex\spike-work\cit-11-output
uv run parse C:/Citadex/spike-work/cit-11-input C:/Citadex/spike-work/cit-24-output --formulas --figures
```

Input directories are scanned without recursion for PDF, DOCX, PPTX and XLSX.
Outputs retain the original extension (`sample.pdf.md`, `sample.pdf.json`) so
Sources with the same stem do not overwrite each other. The model folder defaults
to `C:\Citadex\docling-models`; override it with `--artifacts-path` or
`DOCLING_ARTIFACTS_PATH`.

JSON `blocks` have `type`, `text`, and a `location` with its one-based `number`:
PDF `page`, PPTX `slide`, XLSX `sheet`. DOCX has no stable pagination; its location
is `document: 1`. Text spanning pages is split by provenance character spans.
Tables retain their cell structure in `table`; a spanning table is repeated for
each page, with all its page numbers in `location.numbers`.

`--formulas` enriches detected PDF equations as LaTeX in Markdown and JSON formula
blocks. `--figures` saves detected PDF pictures as PNGs at 2x page scale under
`<original filename>.figures/`. Figure blocks include the relative PNG path,
one-based page number, bounding box (PDF points, with `coord_origin`), and caption
when Docling associates one. Figure links are also included in Markdown.

Benchmark both modes, with figure export enabled in each:

```powershell
uv run parse-bench ../../fixtures/private C:/Citadex/spike-work/parse-bench/full
```

Parsed outputs are retained in the supplied output directory. Reports are written
to `../results/parse-bench-<date>.json` and `.md`, including unsupported files as
skipped. Timings include conversion and export with a new converter per mode;
the formula run follows the baseline in the same process. Peak RAM is the largest
resident working set sampled every 100 ms across both modes, including already
loaded libraries and models. Page, slide and sheet totals include blank content;
figure/equation counts refer to Docling's detections.

Tests generate basic fixtures for all four Source types in temporary directories.
The formula/figure CLI test uses a real typeset page, credited in
`tests/fixtures/README.md`, and requires the prefetched formula model.
`licences` prints
every installed package's declared licence via `importlib.metadata` and exits 1
if anything needs review. SPDX expressions take precedence over classifiers and
the legacy licence field. Unknown licences, bundled terms outside the allowlist,
and expressions with any unlisted OR alternative are flagged conservatively.
The recorded audit in `../results/parse-licences-2026-11-08.tsv` has 10 flags;
these must be resolved before adopting this dependency set under `docs/VISION.md`.

## PDF enrichment (CIT-92)

The separate operation enriches one PDF, leaving the default fast parse unchanged:

```powershell
uv run parse enrich tests/fixtures/fbioe-13-1659002-page-5.pdf C:/Citadex/spike-work/enrichment --artifacts-path C:/Citadex/docling-models
```

It writes `enrichment.json` and `figure-NNN-page-P.png` files directly into the
output directory. Equations include LaTeX and page text for context. Table rows
use one-based table and original row numbers and retain column headers in their
searchable text. Figure bounding boxes are `[left, top, right, bottom]` in the
Docling provenance coordinate system. Stdout contains flushed JSON progress lines
for `equations`, `tables`, `figures` (completed/total pictures), and `done`.
The final JSON is published with an atomic rename; cancellation cannot expose a
partially written `enrichment.json`.

The new contract tests use a fake converter. The reviewer runs the complete
Python suite, including the real offline CPU fixture test:

```powershell
uv run pytest
```

The existing PDF parsing tests also run real CPU models. To verify without any
model execution, use:

```powershell
uv run pytest -q -k 'not pdf and not enrich_cli_exports_fixture'
```

The reviewer also runs the Frontiers golden PDF and records its counts and time
in `docs/benchmarks/M1.md`. Main-process tests use a fake spawn; a real-process
run and cancellation check belong to the reviewer. Cancellation kills the direct
child only, avoiding `taskkill /T` in the sandbox.
