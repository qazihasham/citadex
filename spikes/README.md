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
- `npm run embed:bakeoff` — compare EmbeddingGemma 2 and Qwen3-Embedding-0.6B on the 24 golden-set questions using CPU llama-server embeddings
- `npm run embed:bakeoff -- --speed fixtures/private` — also measure CPU indexing speed for the private PDF corpus
- `npm run grounding:check -- --model gemma|qwen|all` — compare Gemma 4 12B and Qwen3.5-9B as grounding verifiers and cited-answer writers on the golden set

The embedding bake-off reuses Docling JSON already under `C:/Citadex/spike-work/parse-bench/` or `C:/Citadex/spike-work/embed-bakeoff/`; missing parses are generated offline into the latter directory. It writes `results/embed-bakeoff-<date>.json` and `.md`. The JSON includes question-level first relevant ranks; the Markdown summarizes recall@5, MRR@10 and, when `--speed` is given, seconds per Source and passages per second for each model. Both models run with llama.cpp b12192, `--embedding`, their specified pooling mode, `-ngl 0` and context 2048. Retrieval uses cosine similarity; a hit requires an answer-claim quote in a passage or that passage and its same-page neighbour after whitespace/U+FFFE line-break-hyphen normalization.

The grounding check reads `fixtures/golden/seeded-errors.json` and the three `*.claims.json` files. It sends a fresh chat request for each true claim and seeded error, then asks each of the 24 questions with passages on its answer pages plus two same-paper distractor pages. Quote validity uses whitespace and pdfium U+FFFE line-break-hyphen normalization. Parse JSON is reused from `C:/Citadex/spike-work/embed-bakeoff/golden/` when present, with `C:/Citadex/spike-work/parse-bench/` as a fallback. The selected model runs alone on llama.cpp b12192 with GPU offload (`-ngl 99`); Qwen requests disable thinking. Results are written to `results/grounding-check-<date>.json` and `.md`, including verdicts, reasons, per-category catches, seconds per check, and writer quote validity. Real GPU/CPU model runs are performed by the reviewer.

## VibeVoice 7B quantization

With the complete VibeVoice 7B safetensors source in `models/audio/VibeVoice-7B-src/` and audio.cpp v0.9.4 installed at `C:/Citadex/runtimes/audio.cpp/v0.9.4/`, run this from `spikes/`:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/vibevoice-7b-quantize.ps1
```

The script uses audio.cpp's converter and `models/_tools/audio.cpp/model_specs/vibevoice.json` to write:

- `models/audio/VibeVoice-7B-Q6_K-GGUF/vibevoice-7b-q6_k.gguf`
- `models/audio/VibeVoice-7B-Q5_K-GGUF/vibevoice-7b-q5_k.gguf`

The source repository does not include the Qwen2.5 tokenizer files. Before running the script, place `tokenizer_config.json`, `tokenizer.json`, `vocab.json`, and `merges.txt` from [Qwen2.5-7B](https://huggingface.co/Qwen/Qwen2.5-7B/tree/main) in `models/audio/VibeVoice-7B-src/`. The script checks these files along with the weights, converter, and VibeVoice model spec. It uses q8_0 as the base type and overrides the supported Qwen attention and MLP projection weights under `model.language_model.layers` to q6_k or q5_k. The converter retains BF16 or F16 for tensors it cannot encode as q8_0 (including some tokenizer, connector, and prediction-head tensors), so the output does not force every tensor in those components to q8_0. To build one variant, pass `-Type q6_k` or `-Type q5_k` to the script.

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
