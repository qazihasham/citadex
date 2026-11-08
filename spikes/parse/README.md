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

Only layout/table models are needed. OCR, code/formula enrichment, and figure
export are off. Parsing uses CPU inference and the prefetched models offline:

```powershell
$env:HF_HUB_OFFLINE = '1'
uv run parse C:\Citadex\spike-work\cit-11-input C:\Citadex\spike-work\cit-11-output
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

Tests generate all four fixture types in temporary directories. `licences` prints
every installed package's declared licence via `importlib.metadata` and exits 1
if anything needs review. SPDX expressions take precedence over classifiers and
the legacy licence field. Unknown licences, bundled terms outside the allowlist,
and expressions with any unlisted OR alternative are flagged conservatively.
The recorded audit in `../results/parse-licences-2026-11-08.tsv` has 10 flags;
these must be resolved before adopting this dependency set under `docs/VISION.md`.
