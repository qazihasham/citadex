---
id: CIT-83
title: "M1 · Save the podcast Artifact: audio, transcript, Line-up snapshot and verification report"
status: Backlog
labels: [Feature, data, pipeline]
milestone: M1
parent: CIT-54
blocked_by: [CIT-166]
blocks: [CIT-84]
related: [CIT-43, CIT-118, CIT-165]
duplicate_of: null
created: 2026-11-08T22:19:00Z
started: null
completed: null
canceled: null
updated: 2026-11-10T23:05:00Z
---

# M1 · Save the podcast Artifact: audio, transcript, Line-up snapshot and verification report

## Goal

When a Deep Dive job finishes, keep its podcast as an Artifact in the Notebook, with everything the Podcast view (CIT-84) needs, and count it as Notebook activity.

## Facts

- "Artifact" is defined in `docs/GLOSSARY.md`. No Artifact table exists yet.
- Notebook activity: `recordActivity(id)` in `main/workspace.ts`.
- The Deep Dive job's outputs:
  - the grounding stage's verification report;
  - the assembly stage's WAV and its transcript JSON (CIT-166);
  - the job input's Line-up, with Role names and instructions.
- **Voicing is split out:** it moved to CIT-165 (the Higgs adapter) and CIT-166 (the voicing and assembly stages) on 2026-11-11, because the old CIT-83 was too big for one run.

## Acceptance criteria

To be written in full when CIT-166 is Done. Scope:
- an Artifacts table and module;
- the job's last step saves a podcast Artifact (title, created, audio, transcript, Line-up snapshot, verification report) and records Notebook activity;
- the files move out of the job folder into the Notebook's storage;
- tests.

## Comments

### 2026-11-10T22:07:12Z · Claude Code

Rewritten for Higgs Audio v3 4B, which the owner picked over VibeVoice on 2026-11-11 (CIT-118, `docs/MODELS.md`). Was "VibeVoice in Host order".

### 2026-11-10T23:05:00Z · Claude Code

Split: voicing moved to CIT-165 and CIT-166; this ticket keeps saving the Artifact. Status back to Backlog until CIT-166 is Done.
