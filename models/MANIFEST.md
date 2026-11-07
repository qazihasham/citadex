# Model manifest — Local NotebookLM

Generated 2026-11-06 21:53. Paths are relative to `D:\Desktop\Local NotebookLM\models\`.

- Files: 20 · Total size: 51.23 GB (51,226,946,766 bytes)
- Free space on D: after download: 656.3 GB
- D: is an HDD (Seagate ST2000DM008, SATA).
- Verification: on-disk size equals the repo listing size for every file. HF files: the cache metadata commit equals
  the pinned revision and the cache etag equals the LFS SHA-256. Audio files: the audio.cpp package etag (Xet hash)
  equals the file at the listed commit.
- Audio models were installed with the audio.cpp v0.9.4 model manager (`_tools/audio.cpp`, commit f7ac446), which
  records only `main` as the revision; the commit shown is the repo HEAD that the files were checked against.

| Slot | Local path | Size | Source repo | Revision | Licence | Status | Check |
|---|---|---:|---|---|---|---|---|
| LLM (main) | `llm/gemma-4-12b/gemma-4-12b-it-qat-q4_0.gguf` | 6.98 GB | [google/gemma-4-12B-it-qat-q4_0-gguf](https://huggingface.co/google/gemma-4-12B-it-qat-q4_0-gguf) | `29d097773436` | apache-2.0 | keep | OK |
| LLM (main) | `llm/gemma-4-12b/mmproj-gemma-4-12b-it-qat-q4_0.gguf` | 0.18 GB | [google/gemma-4-12B-it-qat-q4_0-gguf](https://huggingface.co/google/gemma-4-12B-it-qat-q4_0-gguf) | `29d097773436` | apache-2.0 | keep | OK |
| LLM (alt) | `llm/qwen3.5-9b/Qwen3.5-9B-Q5_K_M.gguf` | 6.58 GB | [unsloth/Qwen3.5-9B-GGUF](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF) | `3885219b6810` | apache-2.0 | M0 candidate | OK |
| LLM (alt) | `llm/qwen3.5-9b/mmproj-F16.gguf` | 0.92 GB | [unsloth/Qwen3.5-9B-GGUF](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF) | `3885219b6810` | apache-2.0 | M0 candidate | OK |
| Embedding (main) | `embed/embeddinggemma-2/embeddinggemma-2-Q8_0.gguf` | 0.31 GB | [ggml-org/embeddinggemma-2-GGUF](https://huggingface.co/ggml-org/embeddinggemma-2-GGUF) | `6ea3e3a309d1` | apache-2.0 | keep | OK |
| Embedding (main) | `embed/embeddinggemma-2/mmproj-embeddinggemma-2-Q8_0.gguf` | 0.55 GB | [ggml-org/embeddinggemma-2-GGUF](https://huggingface.co/ggml-org/embeddinggemma-2-GGUF) | `6ea3e3a309d1` | apache-2.0 | keep | OK |
| Embedding (alt) | `embed/qwen3-embedding-0.6b/Qwen3-Embedding-0.6B-Q8_0.gguf` | 0.64 GB | [Qwen/Qwen3-Embedding-0.6B-GGUF](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B-GGUF) | `370f27d7550e` | apache-2.0 | M0 candidate | OK |
| Image diffusion | `image/z-image-turbo/z_image_turbo-Q8_0.gguf` | 6.58 GB | [leejet/Z-Image-Turbo-GGUF](https://huggingface.co/leejet/Z-Image-Turbo-GGUF) | `c61c0e422dc8` | apache-2.0 | keep | OK |
| Image text encoder | `image/qwen3-4b-text-encoder/Qwen3-4B-Instruct-2507-Q4_K_M.gguf` | 2.50 GB | [unsloth/Qwen3-4B-Instruct-2507-GGUF](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF) | `a06e946bb6b6` | apache-2.0 | keep | OK |
| Image VAE | `image/vae/split_files/vae/ae.safetensors` | 0.34 GB | [Comfy-Org/z_image_turbo](https://huggingface.co/Comfy-Org/z_image_turbo) | `6fc90a3b1b65` | apache-2.0 | keep | OK |
| Presenter TTS (candidate) [chatterbox_turbo_q8_0] | `audio/Chatterbox-Turbo-GGUF/chatterbox-turbo-q8_0.gguf` | 0.70 GB | [audio-cpp/audio.cpp-gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf) | `fd2fe4c3195b` | MIT (repo card: other) | keep | OK |
| Dialogue TTS [moss_ttsd_q4_k_codec_f16] | `audio/MOSS-TTSD-GGUF/moss_ttsd_q4_k_codec_f16.gguf` | 10.20 GB | [christopherthompson81/MOSS-TTSD-GGUF](https://huggingface.co/christopherthompson81/MOSS-TTSD-GGUF) | `84c3a5cbbf5f` | apache-2.0 | keep | OK |
| Presenter TTS (candidate) [ming_3_0_tts_0_5b_q8_0] | `audio/Ming-3.0-TTS-0.5B-GGUF/ming-3.0-tts-0.5b-q8_0.gguf` | 1.74 GB | [audio-cpp/Ming-3.0-TTS-0.5B-GGUF](https://huggingface.co/audio-cpp/Ming-3.0-TTS-0.5B-GGUF) | `2eb8d37c7f10` | mit | keep | OK |
| Forced aligner [qwen3_forced_aligner_0_6b_q8_0] | `audio/Qwen3-ForcedAligner-0.6B-GGUF/qwen3-forced-aligner-0.6b-q8_0.gguf` | 1.13 GB | [audio-cpp/audio.cpp-gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf) | `fd2fe4c3195b` | Apache-2.0 (repo card: other) | keep | OK |
| Presenter TTS (candidate) [qwen3_tts_1_7b_customvoice_q8_0] | `audio/Qwen3-TTS-12Hz-1.7B-CustomVoice-GGUF/qwen3-tts-12hz-1.7b-customvoice-q8_0.gguf` | 2.82 GB | [audio-cpp/audio.cpp-gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf) | `fd2fe4c3195b` | Apache-2.0 (repo card: other) | keep | OK |
| Voice designer (one-time) [qwen3_tts_1_7b_voicedesign_q8_0] | `audio/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf` | 2.82 GB | [audio-cpp/audio.cpp-gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf) | `fd2fe4c3195b` | Apache-2.0 (repo card: other) | keep | OK |
| Dialogue TTS [vibevoice_1_5b_q8_0] | `audio/VibeVoice-1.5B-GGUF/vibevoice-1.5b-q8_0.gguf` | 3.22 GB | [audio-cpp/audio.cpp-gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf) | `fd2fe4c3195b` | MIT (repo card: other) | keep | OK |
| Presenter TTS (candidate) [voxcpm2_q8_0] | `audio/VoxCPM2-GGUF/voxcpm2-q8_0.gguf` | 2.96 GB | [audio-cpp/audio.cpp-gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf) | `fd2fe4c3195b` | Apache-2.0 (repo card: other) | keep | OK |
| Presenter TTS (CPU fallback) [gradium_phonon_31m_en_q8_0] | `audio/phonon-31m-en/phonon-31m-en-q8_0.gguf` | 85.2 MB | [gradium/phonon-31m-en-audiocpp](https://huggingface.co/gradium/phonon-31m-en-audiocpp) | `2431a0781d54` | apache-2.0 | keep | OK |
| Presenter TTS (CPU fallback) [gradium_phonon_31m_en_q8_0] | `audio/phonon-31m-en/default-voice.safetensors` | 0.3 MB | [gradium/phonon-31m-en-audiocpp](https://huggingface.co/gradium/phonon-31m-en-audiocpp) | `2431a0781d54` | apache-2.0 | keep | OK |

## Full revision hashes

- Comfy-Org/z_image_turbo: `6fc90a3b1b653e935a0d175e260736de25b84df5`
- Qwen/Qwen3-Embedding-0.6B-GGUF: `370f27d7550e0def9b39c1f16d3fbaa13aa67728`
- audio-cpp/Ming-3.0-TTS-0.5B-GGUF: `2eb8d37c7f10672e69c8aa33091baa04c461b66c`
- audio-cpp/audio.cpp-gguf: `fd2fe4c3195bc410f8b817bf7c7519fd822686fb`
- christopherthompson81/MOSS-TTSD-GGUF: `84c3a5cbbf5fbd395bb311de9e4a73738adebf92`
- ggml-org/embeddinggemma-2-GGUF: `6ea3e3a309d12a4779cfda98b8c19800d2d5da71`
- google/gemma-4-12B-it-qat-q4_0-gguf: `29d097773436b69ff9feafd636ab4cf873786537`
- gradium/phonon-31m-en-audiocpp: `2431a0781d54814ea1ddb067849a8c6f24f4aaae`
- leejet/Z-Image-Turbo-GGUF: `c61c0e422dc8b541b7548cf33a4ef8302b0f8085`
- unsloth/Qwen3-4B-Instruct-2507-GGUF: `a06e946bb6b655725eafa393f4a9745d460374c9`
- unsloth/Qwen3.5-9B-GGUF: `3885219b6810b007914f3a7950a8d1b469d598a5`

## Notes

- Qwen3.5-9B: chose Q5_K_M plus mmproj-F16 (F16 picked over BF16).
- Ming 3.0 TTS 0.5B Q8_0 is 1.74 GB (the plan estimated ~1 GB). Phonon 31M includes `default-voice.safetensors`.
- All repos were public; no token was used.
- Download logs: `_logs/`. TLS: Norton Web Shield intercepts HTTPS on this machine, so downloads used
  `_tools/ca-bundle-norton.pem` (certifi + Norton root) via SSL_CERT_FILE. Certificate verification stayed on.
