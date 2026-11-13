# Model manifest — Local NotebookLM

Generated 2026-11-06 21:53. Paths are relative to `D:\Desktop\Local NotebookLM\models\`.

- Files: 20 · Total size: 51.23 GB (51,226,946,766 bytes) at download (before the FLUX.2 files below).
- 2026-11-11: models not needed for the coming spikes were deleted from D:. The rows below are what is left. The app's own models (Qwen3.5-9B, EmbeddingGemma 2, Higgs Audio v3 4B Q8_0, VibeVoice 1.5B) live in `C:\Citadex\models`. Deleted: Gemma 4 12B, Qwen3-Embedding-0.6B, MOSS-TTSD, Qwen3-TTS VoiceDesign, and the D: copies of the app's models. Their sources and revisions are in git history (`git log -p models/MANIFEST.md`).
- 2026-11-13 (CIT-200): FLUX.2 klein 4B Q8_0 and its image decoder added for the M2 Illustration comparison, 4.47 GB. Size and SHA-256 computed from the downloaded files. FLUX.2 klein works with the Qwen3-4B-Instruct-2507 text encoder already used by Z-Image, so no second encoder was downloaded.
- Free space on D: after download: 656.3 GB
- D: is an HDD (Seagate ST2000DM008, SATA).
- Verification: on-disk size equals the repo listing size for every file. HF files: the cache metadata commit equals
  the pinned revision and the cache etag equals the LFS SHA-256. Audio files: the audio.cpp package etag (Xet hash)
  equals the file at the listed commit.
- Audio models were installed with the audio.cpp v0.9.4 model manager (`_tools/audio.cpp`, commit f7ac446), which
  records only `main` as the revision; the commit shown is the repo HEAD that the files were checked against.

| Slot | Local path | Size | Source repo | Revision | Licence | Status | Check |
|---|---|---:|---|---|---|---|---|
| Image diffusion (FLUX.2 klein) | `image/flux2-klein-4b/flux-2-klein-4b-Q8_0.gguf` | 4.30 GB (4,300,629,440 bytes) | [leejet/FLUX.2-klein-4B-GGUF](https://huggingface.co/leejet/FLUX.2-klein-4B-GGUF) | `3b1f5a9dc3ab` | apache-2.0 | keep | OK |
| Image VAE (FLUX.2) | `image/flux2-vae/diffusion_pytorch_model.safetensors` | 0.17 GB (168,120,878 bytes) | [black-forest-labs/FLUX.2-klein-4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) | `e7b7dc27f91d` | apache-2.0 | keep | OK |
| Image diffusion | `image/z-image-turbo/z_image_turbo-Q8_0.gguf` | 6.58 GB | [leejet/Z-Image-Turbo-GGUF](https://huggingface.co/leejet/Z-Image-Turbo-GGUF) | `c61c0e422dc8` | apache-2.0 | keep | OK |
| Image text encoder | `image/qwen3-4b-text-encoder/Qwen3-4B-Instruct-2507-Q4_K_M.gguf` | 2.50 GB | [unsloth/Qwen3-4B-Instruct-2507-GGUF](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF) | `a06e946bb6b6` | apache-2.0 | keep | OK |
| Image VAE | `image/vae/split_files/vae/ae.safetensors` | 0.34 GB | [Comfy-Org/z_image_turbo](https://huggingface.co/Comfy-Org/z_image_turbo) | `6fc90a3b1b65` | apache-2.0 | keep | OK |
| Presenter TTS (candidate) [chatterbox_turbo_q8_0] | `audio/Chatterbox-Turbo-GGUF/chatterbox-turbo-q8_0.gguf` | 0.70 GB | [audio-cpp/audio.cpp-gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf) | `fd2fe4c3195b` | MIT (repo card: other) | keep | OK |
| Presenter TTS (candidate) [ming_3_0_tts_0_5b_q8_0] | `audio/Ming-3.0-TTS-0.5B-GGUF/ming-3.0-tts-0.5b-q8_0.gguf` | 1.74 GB | [audio-cpp/Ming-3.0-TTS-0.5B-GGUF](https://huggingface.co/audio-cpp/Ming-3.0-TTS-0.5B-GGUF) | `2eb8d37c7f10` | mit | keep | OK |
| Forced aligner [qwen3_forced_aligner_0_6b_q8_0] | `audio/Qwen3-ForcedAligner-0.6B-GGUF/qwen3-forced-aligner-0.6b-q8_0.gguf` | 1.13 GB | [audio-cpp/audio.cpp-gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf) | `fd2fe4c3195b` | Apache-2.0 (repo card: other) | keep | OK |
| Presenter TTS (candidate) [qwen3_tts_1_7b_customvoice_q8_0] | `audio/Qwen3-TTS-12Hz-1.7B-CustomVoice-GGUF/qwen3-tts-12hz-1.7b-customvoice-q8_0.gguf` | 2.82 GB | [audio-cpp/audio.cpp-gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf) | `fd2fe4c3195b` | Apache-2.0 (repo card: other) | keep | OK |
| Presenter TTS (candidate) [voxcpm2_q8_0] | `audio/VoxCPM2-GGUF/voxcpm2-q8_0.gguf` | 2.96 GB | [audio-cpp/audio.cpp-gguf](https://huggingface.co/audio-cpp/audio.cpp-gguf) | `fd2fe4c3195b` | Apache-2.0 (repo card: other) | keep | OK |
| Presenter TTS (CPU fallback) [gradium_phonon_31m_en_q8_0] | `audio/phonon-31m-en/phonon-31m-en-q8_0.gguf` | 85.2 MB | [gradium/phonon-31m-en-audiocpp](https://huggingface.co/gradium/phonon-31m-en-audiocpp) | `2431a0781d54` | apache-2.0 | keep | OK |
| Presenter TTS (CPU fallback) [gradium_phonon_31m_en_q8_0] | `audio/phonon-31m-en/default-voice.safetensors` | 0.3 MB | [gradium/phonon-31m-en-audiocpp](https://huggingface.co/gradium/phonon-31m-en-audiocpp) | `2431a0781d54` | apache-2.0 | keep | OK |

## Full revision hashes

- leejet/FLUX.2-klein-4B-GGUF: `3b1f5a9dc3abb32238b053aeb3d823c30afdacbd`
- black-forest-labs/FLUX.2-klein-4B: `e7b7dc27f91deacad38e78976d1f2b499d76a294`
- Comfy-Org/z_image_turbo: `6fc90a3b1b653e935a0d175e260736de25b84df5`
- audio-cpp/Ming-3.0-TTS-0.5B-GGUF: `2eb8d37c7f10672e69c8aa33091baa04c461b66c`
- audio-cpp/audio.cpp-gguf: `fd2fe4c3195bc410f8b817bf7c7519fd822686fb`
- gradium/phonon-31m-en-audiocpp: `2431a0781d54814ea1ddb067849a8c6f24f4aaae`
- leejet/Z-Image-Turbo-GGUF: `c61c0e422dc8b541b7548cf33a4ef8302b0f8085`
- unsloth/Qwen3-4B-Instruct-2507-GGUF: `a06e946bb6b655725eafa393f4a9745d460374c9`

## Notes

- Ming 3.0 TTS 0.5B Q8_0 is 1.74 GB (the plan estimated ~1 GB). Phonon 31M includes `default-voice.safetensors`.
- All repos were public; no token was used.
- Download logs: `_logs/`. TLS: Norton Web Shield intercepts HTTPS on this machine, so downloads used
  `_tools/ca-bundle-norton.pem` (certifi + Norton root) via SSL_CERT_FILE. Certificate verification stayed on.
