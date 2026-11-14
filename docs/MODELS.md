# Models and engines

The current pick for each slot. Every pick is a **Hypothesis** until M0 (or the M2 spikes) measures it on the owner's machine; then it becomes **Accepted** or **Replaced**, with a link to the evidence in `docs/benchmarks/`. When a slot is decided, delete the loser's files and its row here. File details and checksums are in `models/MANIFEST.md`.

## Models

| Slot | Pick | Challenger | Engine | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| LLM (chat, scripts, figures) | Qwen3.5-9B Q5_K_M + projector (7.5 GB) | Gemma 4 12B QAT Q4_0 + projector (7.2 GB) | llama.cpp | Accepted, M0: better verifier on the golden set (66% of seeded errors caught vs 55%, both 1.7% false flags), faster and lighter; Gemma wrote slightly more valid quotes (96% vs 91%). Neither verifier alone meets the GROUNDING semantic target (see CIT-13 note). Gemma's files deleted 2026-11-11 | `docs/benchmarks/M0.md` (CIT-8, CIT-19, CIT-13) |
| Embeddings | EmbeddingGemma 2 Q8_0 (text and images in one index) | Qwen3-Embedding-0.6B Q8_0 | llama.cpp, CPU | Accepted, M0: recall@5 0.71 vs 0.25 on the 24 golden questions, and 2× faster on CPU (about 54 passages/s, 1.3 s per paper). Qwen's low score may be a setup issue (hypothesis); its files were deleted 2026-11-11 after CIT-77 confirmed retrieval | `docs/benchmarks/M0.md` (CIT-12) |
| Reranker | Qwen3-Reranker-0.6B, or rerank with the LLM | — | llama.cpp | Hypothesis, M1. Not downloaded | — |
| Podcast voices | Higgs Audio v3 4B Q8_0 (5.1 GB file) | VibeVoice 1.5B Q8_0 (3.2 GB), lighter and faster fallback | audio.cpp | Accepted, M0, 2026-11-11: the owner judged Higgs better "hands down" over VibeVoice 1.5B (same Voices and scripts, 2 and 4 Hosts), then preferred Q8_0 over BF16 slightly in a blind A/B on both casts. Peak 7.0 GB; RTF 0.37–0.45 on a free card. One Host per request (15 s reference plus its transcript), turns joined in script order. Higgs can run away (hit `max_tokens`, or keep talking past the text), so each request needs a length guard and a seed retry. Non-commercial model licence, allowed since 2026-11-10 | `docs/benchmarks/M0.md` (CIT-118, owner's new Voices) |
| Presenter voice | Higgs Audio v3 4B Q8_0, cloning a Voice (the same model as the podcasts) | Phonon-31M Q8_0 on the CPU (backup when the GPU is busy) | audio.cpp | Accepted, M2, 2026-11-14: the owner picked Higgs best in a blind test against Ming-3.0-TTS-0.5B ("fine") and VoxCPM2 ("a lot of artifacts"), all cloning Ryan. Peak 5.7 GB above idle | `docs/benchmarks/M2.md` (CIT-198, CIT-199) |
| Voice design (one-time) | Qwen3-TTS 1.7B VoiceDesign: make original voices, keep the clips | — | audio.cpp | Accepted, M0: owner picked two designed voices (design-A-1, design-B-2) over the nine presets. The clips are kept; the model was deleted 2026-11-11 (download it again to design more) | `docs/benchmarks/M0.md` (CIT-9, CIT-20) |
| Script-to-audio timing | Qwen3-ForcedAligner-0.6B Q8_0 | — | audio.cpp | Hypothesis, M3 | — |
| Illustrations | FLUX.2 klein 4B Q8_0 + Qwen3-4B-Instruct-2507 text encoder + FLUX.2 image decoder (default) | Z-Image Turbo Q8_0 (optional second model, offered as a download; the owner prefers it for some styles) | stable-diffusion.cpp | Accepted, M2, 2026-11-14: FLUX.2 klein is the default because it is 2.4× faster (2.9 s vs 7.1 s per 1280×720 image). Peak 9.1 GB above idle at 1280×720 with everything on the GPU; with the text encoder on the CPU (`--backend te=cpu`) it is 7.3 GB at the same speed, which the app should use | `docs/benchmarks/M2.md` (CIT-201) |
| Document parsing | Docling, CPU-only PyTorch, with pypdfium2 for figures | — | Python sidecar (uv) | Hypothesis, M0 | — |

Licences follow the rule in `docs/VISION.md`. Docling's MPL-2.0 and PSF dependencies pass it (full list: `spikes/results/parse-licences-2026-11-08.tsv`), and so does Pocket TTS (CC-BY-4.0, credit required).

## Engines

| Engine | Version | Status |
| --- | --- | --- |
| llama.cpp (`llama-server`), Windows CUDA | Pinned in M0 | — |
| audio.cpp, Windows CUDA | v0.9.4 | — |
| stable-diffusion.cpp, Windows CUDA | Pinned in M0 | — |
| Search store | SQLite + sqlite-vec + FTS5 (hybrid) | Hypothesis, M1 |
| Video render | HTML scenes in Electron, encoded with WebCodecs (GPU) and written to MP4 with Mediabunny (MPL-2.0, unmodified) | Hypothesis, M2 spike. Remotion dropped: its licence isn't open source. Fallbacks, used only if Chromium's own encoders fail or sound worse (copyleft licences are a soft no: used only when clearly better, owner 2026-11-13): `@mediabunny/aac-encoder` (built on libavcodec) for AAC, or an unmodified LGPL ffmpeg run as a separate process, which the installer must then bundle |
| Slides | PptxGenJS for PPTX; PDF printed from the HTML scenes | Hypothesis, M2. HTML export dropped (owner, 2026-11-14) |
| PPTX pages as images (Slides to video) | LibreOffice, headless, converting PPTX to PDF; bundled in the installer (about 300 MB, MPL-2.0, unmodified) | Picked by the owner, 2026-11-14 (copyleft soft no accepted: the standard choice). Fidelity and time not yet measured. PDF decks need no converter |

## Rejected

- Presenter voice candidates (owner, 2026-11-14, CIT-199): VoxCPM2 ("a lot of artifacts"), Qwen3-TTS 1.7B CustomVoice and Chatterbox Turbo ("bad"; neither can clone the owner's Voices in audio.cpp). Ming-3.0-TTS-0.5B was "fine" but not picked. Files of the three rejected models deleted 2026-11-14; Ming's are kept for now.

- MOSS-TTSD: 11.6 GB peak on a 2-minute script, over the VRAM rule; a 10-minute script didn't finish in 60 minutes; the owner preferred VibeVoice blind (CIT-21, CIT-23). Files deleted 2026-11-11.
- VibeVoice 7B Q8_0: the official audio.cpp build is a 10.6 GB file and peaks at about 13.3 GB (its model card, RTX 5090), over the card. A lower quantization made with audio.cpp's own `audiocpp_gguf` (Q6_K or Q5_K, sensitive parts kept higher) is untested; see the 7B spike.
- Fish Audio Drama 3: about 22 GB at Q4.
- Higgs Audio v3 4B BF16: no better than Q8_0 in the owner's blind A/B (2026-11-11), with 2.9 GB more VRAM and 1.6× slower. Files deleted 2026-11-11.
- Fish Audio S2 Pro Q8_0: the owner judged it poor (CIT-118, 2026-11-10).
- VibeVoice 7B (Q6_K, Q4_K): over the GPU rule at Q6_K, "very robotic" at Q4_K (CIT-118); Higgs was picked instead.
- Rejected for licence before 2026-11-10, when the owner allowed non-commercial model licences (candidates again): Breeze TTS 2, Voxtral, Kitten TTS 2, NeuTTS, Supertonic 3, OmniVoice, IndexTTS-2, Magpie, MinerU, Marker.
- Too big for 12 GB: Qwen3.6/3.8-27B, Gemma 4 26B-A4B, Ming-3.0-tts-tiny.
- Dropped: CUDA PyTorch (about 2.5 GB more disk), SoulX-Podcast (no audio.cpp support), Dia2 (2-minute cap).
