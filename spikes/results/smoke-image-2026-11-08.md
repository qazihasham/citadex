# smoke-image · 2026-11-08

## Environment

| Field | Value |
| --- | --- |
| Date | 2026-11-08 |
| GPU | NVIDIA GeForce RTX 4070 |
| Driver | 595.79 |

## Results

| Measurement | Value |
| --- | --- |
| commandLine | "C:\\Citadex\\runtimes\\stable-diffusion.cpp\\master-1056-9234ad8\\sd-cli.exe" "--diffusion-model" "D:\\Desktop\\Local NotebookLM\\models\\image\\z-image-turbo\\z_image_turbo-Q8_0.gguf" "--vae" "D:\\Desktop\\Local NotebookLM\\models\\image\\vae\\split_files\\vae\\ae.safetensors" "--llm" "D:\\Desktop\\Local NotebookLM\\models\\image\\qwen3-4b-text-encoder\\Qwen3-4B-Instruct-2507-Q4_K_M.gguf" "-p" "a hand-drawn whiteboard sketch of a lightbulb, black marker on white" "--cfg-scale" "1.0" "--steps" "8" "-H" "512" "-W" "512" "--seed" "42" "-o" "C:\\Citadex\\spike-work\\smoke\\z-image.png" |
| wallTimeMs | 170493 |
| exitCode | 0 |
| timedOut | false |
| imageSize | {"width":512,"height":512} |
| baselineVramMiB | 1037 |
| peakVramMiB | 8419 |
| peakVramDeltaMiB | 7382 |
| vramAfterExitMiB | 1037 |
| vramWithin300MiBOfBaseline | true |
| pass | true |
