---
id: CIT-17
title: "M0 · Smoke-test stable-diffusion.cpp with Z-Image Turbo"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-6]
blocks: []
related: []
duplicate_of: null
created: 2026-11-07T22:43:40Z
started: 2026-11-08T01:00:37Z
completed: 2026-11-08T01:08:08Z
canceled: null
updated: 2026-11-08T01:08:08Z
---

# M0 · Smoke-test stable-diffusion.cpp with Z-Image Turbo

## Goal

Prove `sd-cli` from CIT-6 makes one image with Z-Image Turbo on the GPU.

## Facts (looked up 2026-11-08, from stable-diffusion.cpp `docs/z_image.md` at master-1056-9234ad8)

* Binary: `sd-cli.exe` under `<runtimesDir>/stable-diffusion.cpp/master-1056-9234ad8/` (check the unzip layout).
* Command shape: `sd-cli --diffusion-model <z_image_turbo-Q8_0.gguf> --vae <ae.safetensors> --llm <Qwen3-4B-Instruct-2507-Q4_K_M.gguf> -p "<prompt>" --cfg-scale 1.0 --steps 8 -H 512 -W 512 -o <png>`. Leave out `--offload-to-cpu` so it runs fully on the GPU, unless it doesn't fit; if so, record that.
* Models: `<modelsDir>/image/z-image-turbo/z_image_turbo-Q8_0.gguf`, `<modelsDir>/image/qwen3-4b-text-encoder/Qwen3-4B-Instruct-2507-Q4_K_M.gguf`, `<modelsDir>/image/vae/split_files/vae/ae.safetensors`.

## Acceptance criteria

- [ ] `npm run smoke:image` writes `<workDir>/smoke/z-image.png` (512×512) from the prompt "a hand-drawn whiteboard sketch of a lightbulb, black marker on white".
- [ ] The result (spike `smoke-image`) records: exact command line, wall time, peak VRAM minus baseline, and VRAM after exit (within 300 MiB of the baseline).
- [ ] Show the output.

## Out of scope

Image quality and style; illustration bake-off (M2).

## Comments

### 2026-11-08T01:08:07Z · Muhammad Hasham Qazi

Review passed (first attempt).

- **Implementer:** Codex `gpt-6-luna` high. Codex couldn't run the smoke test in its sandbox (`tsx` failed with `uv_os_get_passwd ENOMEM`), so Claude ran it.
- **Real GPU run:** 512×512 PNG, clean and on-prompt (whiteboard lightbulb). 170.5 s wall time, cold, about 9.4 GB of model files from the HDD. Peak VRAM +7.4 GB (8.4 GB total), back to baseline after exit. No CPU offload needed.
- Tests: 72/72. Typecheck clean. Numbers are in `docs/benchmarks/M0.md`.
