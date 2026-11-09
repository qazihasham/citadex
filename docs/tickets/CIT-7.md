---
id: CIT-7
title: "M0 · Measure disk read speed of C: (NVMe) and D: (HDD)"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: null
blocked_by: [CIT-5]
blocks: [CIT-18]
related: []
duplicate_of: null
created: 2026-11-07T20:44:32Z
started: 2026-11-08T01:08:10Z
completed: 2026-11-08T01:19:37Z
canceled: null
updated: 2026-11-08T01:19:37Z
---

# M0 · Measure disk read speed of C: (NVMe) and D: (HDD)

## Goal

Measure unbuffered sequential read speed of the two drives on real model files, so the storage split (`docs/adr/0003`) rests on numbers.

## Facts

* C: is a Kingston NV2 1 TB NVMe; D: is a Seagate ST2000DM008 HDD (the models are there now).
* Test files: `<modelsDir>/llm/gemma-4-12b/gemma-4-12b-it-qat-q4_0.gguf` (6.98 GB) and `<modelsDir>/audio/MOSS-TTSD-GGUF/moss_ttsd_q4_k_codec_f16.gguf` (10.2 GB).
* Windows caches recently read files in RAM, so a plain second read measures RAM, not the disk. Use Microsoft DiskSpd (MIT licence, [github.com/microsoft/diskspd](<http://github.com/microsoft/diskspd>), Windows release zip) with caching disabled (`-Sh`) for sequential reads (`-si`), or another cache-bypassing method. Record the method.

## Acceptance criteria

- [ ] `npm run bench:disk` measures MB/s for both files on D: and on temporary copies in `C:\Citadex\load-test\`, and writes a result (spike `disk-read`) with throughput and estimated load time (size ÷ throughput) per file per drive.
- [ ] The temporary copies are deleted at the end, and the result says so.
- [ ] Show the output.

## Out of scope

Measuring engine time to ready (CIT-18).

## Comments

### 2026-11-08T01:19:36Z · Muhammad Hasham Qazi

Review passed after two fixes.

- **Implementer:** Codex `gpt-6-luna` high, plus two fresh fix runs:
  1. The cleanup called `rmSync` without `recursive` on a directory, which threw before `writeResult` and lost the measurements.
  2. The parser expected a `MiBPerSecond` element that DiskSpd v2.3 doesn't emit. It now computes ReadBytes ÷ TestTimeSeconds; the schema was verified by Claude on a real run.
- **Real run (Claude):** HDD (D:) 185–205 MiB/s; NVMe (C:) 2,886–2,966 MiB/s. Estimated loads: Gemma 32 s vs 2.2 s, MOSS-TTSD 53 s vs 3.4 s. Temporary copies deleted.
- Tests: 75/75. Numbers are in `docs/benchmarks/M0.md`; they support `docs/adr/0003`.
