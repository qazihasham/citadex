---
id: CIT-43
title: "M1 · Podcast job uses the Line-up"
status: Canceled
labels: [Feature, data, pipeline]
milestone: M1
parent: CIT-25
blocked_by: [CIT-39]
blocks: []
related: [CIT-22, CIT-27, CIT-54, CIT-82, CIT-83]
duplicate_of: null
created: 2026-11-08T11:59:55Z
started: null
completed: null
canceled: 2026-11-08T22:19:30Z
updated: 2026-11-08T22:19:30Z
---

# M1 · Podcast job uses the Line-up

## Goal

A Deep Dive podcast is made with its Line-up: the script uses the Hosts' names and Role instructions, VibeVoice gets the Voices in Host order, the transcript is labelled with names, and the podcast Artifact keeps a copy of the Line-up. Spec: CIT-25 (seam 2).

## Facts

* **Also blocked by M1 work not ticketed yet:** the podcast job (script and voicing stages, Artifacts). This ticket stays in Backlog until then.
* Voicing: Host N → `Speaker N`; `voice_samples` = the Voices' reference clips in Host order (verified in M0, CIT-22). Converter from CIT-27.
* The script prompt puts the grounding rules (`docs/GROUNDING.md`) above Role instructions, so grounding wins. Hosts may call each other by name.
* Snapshot stored with the Artifact: Host count; per Host the Voice id and name, Role name and instructions.

## Acceptance criteria

- [ ] Podcast job tests with a fake LLM and a fake voice engine: the prompt holds names and Role instructions after the grounding rules; `voice_samples` are in Host order; the transcript uses names; the Artifact's snapshot is unchanged after the Role is later edited or deleted.
- [ ] `npm run check` passes.

## Comments

### 2026-11-08T22:19:31Z · Muhammad Hasham Qazi

Split into the M1 core tickets: CIT-82 (script stage uses the Line-up snapshot: Host names and Role instructions) and CIT-83 (voicing in Host order as `Speaker N`, transcript with names, Artifact keeps the Line-up). Canceled as covered by those two.
