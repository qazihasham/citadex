# Models and engines

The current pick for each slot. Every pick is a **Hypothesis** until M0 (or the M2 spikes) measures it on the owner's machine; then it becomes **Accepted** or **Replaced**, with a link to the evidence in `docs/benchmarks/`. When a slot is decided, delete the loser's files and its row here. File details and checksums are in `models/MANIFEST.md`.

## Models

| Slot | Pick | Challenger | Engine | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| LLM (chat, scripts, figures) | Qwen3.5-9B Q5_K_M + projector (7.5 GB) | Gemma 4 12B QAT Q4_0 + projector (7.2 GB) | llama.cpp | Accepted, M0: better verifier on the golden set (66% of seeded errors caught vs 55%, both 1.7% false flags), faster and lighter; Gemma wrote slightly more valid quotes (96% vs 91%). Neither verifier alone meets the GROUNDING semantic target (see CIT-13 note) | `docs/benchmarks/M0.md` (CIT-8, CIT-19, CIT-13) |
| Embeddings | EmbeddingGemma 2 Q8_0 (text and images in one index) | Qwen3-Embedding-0.6B Q8_0 | llama.cpp, CPU | Accepted, M0: recall@5 0.71 vs 0.25 on the 24 golden questions, and 2× faster on CPU (about 54 passages/s, 1.3 s per paper). Qwen's low score may be a setup issue (hypothesis); its files are kept until CIT-77 confirms retrieval | `docs/benchmarks/M0.md` (CIT-12) |
| Reranker | Qwen3-Reranker-0.6B, or rerank with the LLM | — | llama.cpp | Hypothesis, M1. Not downloaded | — |
| Podcast voices | Higgs Audio v3 4B BF16 (8.5 GB file) | VibeVoice 1.5B Q8_0 (3.2 GB), lighter and faster fallback | audio.cpp | Accepted, M0, 2026-11-11: the owner judged Higgs better "hands down" over VibeVoice 1.5B with the same Voices and scripts (2 and 4 Hosts). Peak 9.9 GB, under the 10.5 GB rule; RTF 0.61–0.72 on a free card. One Host per request (15 s reference plus its transcript), turns joined in script order; a turn can run away to `max_tokens`, so each Host needs a retry with another seed. Non-commercial model licence, allowed since 2026-11-10 | `docs/benchmarks/M0.md` (CIT-118, owner's new Voices) |
| Presenter voice | Bake-off: Qwen3-TTS 1.7B, Ming-3.0-TTS-0.5B, VoxCPM2, Chatterbox Turbo | Phonon-31M (CPU fallback) | audio.cpp | Hypothesis, M2 spike | — |
| Voice design (one-time) | Qwen3-TTS 1.7B VoiceDesign: make original voices, keep the clips | — | audio.cpp | Accepted, M0: owner picked two designed voices (design-A-1, design-B-2) over the nine presets | `docs/benchmarks/M0.md` (CIT-9, CIT-20) |
| Script-to-audio timing | Qwen3-ForcedAligner-0.6B Q8_0 | — | audio.cpp | Hypothesis, M3 | — |
| Illustrations | Z-Image Turbo Q8_0 + Qwen3-4B text encoder + VAE | FLUX.2 klein 4B (not downloaded) | stable-diffusion.cpp | Hypothesis, M2 spike | — |
| Document parsing | Docling, CPU-only PyTorch, with pypdfium2 for figures | — | Python sidecar (uv) | Hypothesis, M0 | — |

Licences follow the rule in `docs/VISION.md`. Docling's MPL-2.0 and PSF dependencies pass it (full list: `spikes/results/parse-licences-2026-11-08.tsv`), and so does Pocket TTS (CC-BY-4.0, credit required).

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

- MOSS-TTSD: 11.6 GB peak on a 2-minute script, over the VRAM rule; a 10-minute script didn't finish in 60 minutes; the owner preferred VibeVoice blind (CIT-21, CIT-23). Model files kept on D: (`models/audio/MOSS-TTSD-GGUF`) as a backup only.
- VibeVoice 7B Q8_0: the official audio.cpp build is a 10.6 GB file and peaks at about 13.3 GB (its model card, RTX 5090), over the card. A lower quantization made with audio.cpp's own `audiocpp_gguf` (Q6_K or Q5_K, sensitive parts kept higher) is untested; see the 7B spike.
- Fish Audio Drama 3: about 22 GB at Q4.
- Fish Audio S2 Pro Q8_0: the owner judged it poor (CIT-118, 2026-11-10).
- VibeVoice 7B (Q6_K, Q4_K): over the GPU rule at Q6_K, "very robotic" at Q4_K (CIT-118); Higgs was picked instead.
- Rejected for licence before 2026-11-10, when the owner allowed non-commercial model licences (candidates again): Breeze TTS 2, Voxtral, Kitten TTS 2, NeuTTS, Supertonic 3, OmniVoice, IndexTTS-2, Magpie, MinerU, Marker.
- Too big for 12 GB: Qwen3.6/3.8-27B, Gemma 4 26B-A4B, Ming-3.0-tts-tiny.
- Dropped: CUDA PyTorch (about 2.5 GB more disk), SoulX-Podcast (no audio.cpp support), Dia2 (2-minute cap).
