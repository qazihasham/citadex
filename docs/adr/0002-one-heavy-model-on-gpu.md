# One heavy model on the GPU at a time

The Electron main process owns a job queue and a scheduler that loads, runs and unloads one heavy model at a time, and each job stage writes its result to disk before the next stage starts. On a 12 GB card with at least 1.5 GB kept free for other apps, the LLM, the dialogue voice model and the image model cannot be resident together. Writing every stage to disk also makes jobs resumable after a crash or restart.

## Consequences

- Model swaps are on the critical path of every multi-stage job, so model files live on the NVMe drive (`0003`).
- Revisit if swap time comes to dominate job time.
