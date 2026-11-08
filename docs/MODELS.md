# Models and engines

The current pick for each slot. Every pick is a **Hypothesis** until M0 (or the M2 spikes) measures it on the owner's machine; then it becomes **Accepted** or **Replaced**, with a link to the evidence in `docs/benchmarks/`. When a slot is decided, delete the loser's files and its row here. File details and checksums are in `models/MANIFEST.md`.

## Models

| Slot | Pick | Challenger | Engine | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| LLM (chat, scripts, figures) | Gemma 4 12B QAT Q4_0 + projector (7.2 GB) | Qwen3.5-9B Q5_K_M + projector (7.5 GB) | llama.cpp | Hypothesis, M0. Speed and VRAM measured: both pass; Qwen faster and lighter. Quality check (CIT-13) pending | `docs/benchmarks/M0.md` (CIT-8, CIT-19) |
| Embeddings | EmbeddingGemma 2 Q8_0 (text and images in one index) | Qwen3-Embedding-0.6B Q8_0 | llama.cpp, CPU | Hypothesis, M0 | — |
| Reranker | Qwen3-Reranker-0.6B, or rerank with the LLM | — | llama.cpp | Hypothesis, M1. Not downloaded | — |
| Podcast voices | MOSS-TTSD q4_k, f16 heads (10.2 GB) | VibeVoice 1.5B Q8_0 (3.2 GB) | audio.cpp | Hypothesis, M0. MOSS measured over the VRAM rule (11.6 GB peak on 2 min; 10-minute render timed out after 60 min). VibeVoice passes (5.0 GB peak, RTF 0.27 on the 10-minute script). Listening verdict (CIT-23) pending | `docs/benchmarks/M0.md` (CIT-21, CIT-22) |
| Presenter voice | Bake-off: Qwen3-TTS 1.7B, Ming-3.0-TTS-0.5B, VoxCPM2, Chatterbox Turbo | Phonon-31M (CPU fallback) | audio.cpp | Hypothesis, M2 spike | — |
| Voice design (one-time) | Qwen3-TTS 1.7B VoiceDesign: make 3–4 original voices, keep the clips, delete the model | — | audio.cpp | Hypothesis | — |
| Script-to-audio timing | Qwen3-ForcedAligner-0.6B Q8_0 | — | audio.cpp | Hypothesis, M3 | — |
| Illustrations | Z-Image Turbo Q8_0 + Qwen3-4B text encoder + VAE | FLUX.2 klein 4B (not downloaded) | stable-diffusion.cpp | Hypothesis, M2 spike | — |
| Document parsing | Docling, CPU-only PyTorch, with pypdfium2 for figures | — | Python sidecar (uv) | Hypothesis, M0 | — |

Waiting for the owner:
- Pocket TTS (CC-BY-4.0, attribution only) is not allowed unless the owner approves it.
- Docling's unavoidable dependencies include licences not named in `docs/VISION.md`: MPL-2.0 (certifi, tqdm; weak copyleft, used unmodified) and PSF (defusedxml, pywin32, typing_extensions; permissive). Others are permissive variants (Zlib, BSL-1.0, 0BSD, CC0, CNRI-Python in numpy, torch, regex, pypdfium2). Full list: `spikes/results/parse-licences-2026-11-08.tsv`. Needs the owner to extend the allowed list or reject Docling.

## Engines

| Engine | Version | Status |
| --- | --- | --- |
| llama.cpp (`llama-server`), Windows CUDA | Pinned in M0 | — |
| audio.cpp, Windows CUDA | v0.9.4 | — |
| stable-diffusion.cpp, Windows CUDA | Pinned in M0 | — |
| Search store | SQLite + sqlite-vec + FTS5 (hybrid) | Hypothesis, M1 |
| Video render | Remotion + ffmpeg (NVENC) | Hypothesis, M2 |
| Slides | PptxGenJS, HTML, PDF | Hypothesis, M2 |

## Rejected

- VibeVoice 7B: its only audio.cpp build is 10.6 GB, over the VRAM rule.
- Fish Audio Drama 3: revenue-capped licence and about 22 GB at Q4.
- Licence fails: Higgs Audio V3, Breeze TTS 2, Voxtral, Kitten TTS 2, NeuTTS, Supertonic 3, OmniVoice, IndexTTS-2, Magpie, MinerU, Marker.
- Too big for 12 GB: Qwen3.6/3.8-27B, Gemma 4 26B-A4B, Ming-3.0-tts-tiny.
- Dropped: CUDA PyTorch (about 2.5 GB more disk), SoulX-Podcast (no audio.cpp support), Dia2 (2-minute cap).
