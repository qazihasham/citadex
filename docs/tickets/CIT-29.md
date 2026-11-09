---
id: CIT-29
title: "M0 · Build the Voice library: preview clips and catalogue"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: CIT-25
blocked_by: [CIT-26]
blocks: [CIT-34, CIT-39]
related: [CIT-22, CIT-44]
duplicate_of: null
created: 2026-11-08T11:57:57Z
started: 2026-11-08T14:37:09Z
completed: 2026-11-08T14:42:57Z
canceled: null
updated: 2026-11-08T19:39:06Z
---

# M0 · Build the Voice library: preview clips and catalogue

## Goal

Turn the owner's picked Voices into the Voice library the app will ship: per Voice a reference clip and a preview clip voiced by VibeVoice, plus a catalogue. Adding more Voices later must be a data change plus a re-run. Spec: CIT-25.

## Facts (2026-11-08)

* Seven Voices for now, in catalogue order: Theo (hosts/B.wav), Maya (hosts/A.wav), Ethan (Ethan-1), Isla (Isla-1), Sam (Sam-2), Nora (Nora-3), Oliver (Oliver-1), each with a one-line description for the app. Jess is out until a second-round candidate passes.
* Preview line: "Hi, I'm <name>. Welcome to Citadex! Today we're digging into how sleep shapes memory, so let's get started." One-Host VibeVoice request, seed 7.
* Output `<workDir>/voices/library/`: `<id>/reference.wav`, `<id>/preview.wav`, `catalogue.json` with relative paths.

## Acceptance criteria

- [ ] `npm run voices:library:build [-- --force]` builds 7 reference clips, 7 previews and the catalogue, skipping existing previews unless forced.
- [ ] Unit tests: preview line, catalogue builder, skip rule.
- [ ] Tests pass. Claude runs the renders and listens to a preview.

## Comments

### 2026-11-08T14:42:57Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, plus one `--ephemeral` type fix (effort `medium`): `VoiceCatalogueEntry` wrongly required the spike-only `source` path, so typecheck failed while the tests passed.

Claude ran the build on the GPU: 7 Voices in `C:\Citadex\spike-work\voices\library\` (reference + preview each, `catalogue.json` with relative paths, in order Theo, Maya, Ethan, Isla, Sam, Nora, Oliver). Previews 6.5–8.4 s, about 5 s per render, peak about 5.5 GB. Claude can't listen, so as a proxy compared median pitch reference → preview: every preview stays in its Voice's range (Maya, Ethan, Sam within a few Hz; Theo, Isla, Nora, Oliver 30–40 Hz higher, plausibly from the upbeat greeting). The owner should play the previews. Typecheck clean; 115/115 tests (outside the sandbox). Numbers in `docs/benchmarks/M0.md`.
