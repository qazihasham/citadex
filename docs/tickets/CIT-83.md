---
id: CIT-83
title: "M1 · Save the podcast Artifact: audio, transcript, Line-up snapshot and verification report"
status: Done
labels: [Feature, data, pipeline]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-84]
related: [CIT-43, CIT-118, CIT-165]
duplicate_of: null
created: 2026-11-08T22:19:00Z
started: 2026-11-11T02:26:52Z
completed: 2026-11-11T03:18:46Z
canceled: null
updated: 2026-11-11T03:18:46Z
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

## Decisions (Claude, 2026-11-11)

- **A `save` stage** (step "Saving the podcast") runs after `assembly`, so a resumed job saves exactly once. The Artifact row carries `job_id` (unique), so a re-run of the stage reuses the row instead of making a second Artifact.
- **Files** live in `<storageRoot>/Artifacts/<artifactId>/`: `audio.wav`, `transcript.json`, `report.json`. They are copied from the job folder (atomic temp-and-rename), and the job folder is left as it is.
- **Title:** "Deep Dive · <first Source title>" for one Source, or "Deep Dive · N Sources". It can be renamed later (CIT-84).

## What to build

1. **Migration:** an `artifacts` table: `id`, `notebook_id`, `kind` ('podcast'), `title`, `created_at`, `job_id` (unique), `duration_seconds`, `line_up` (JSON snapshot of the job input's Hosts with Voice and Role names and instructions), `source_ids` (JSON), `deleted_at`.
2. **`main/artifacts.ts`:**
   - `listArtifacts(notebookId)` (not deleted, newest first);
   - `getPodcast(id)`, returning title, created, duration, Line-up, `audioUrl` (`citadex-media://artifacts/<id>/audio.wav`), transcript lines and report;
   - `renameArtifact(id, title)`;
   - `trashArtifact(id)`.
3. **Trash:** `workspace.trash()` lists trashed Artifacts (kind "Podcast", with their Notebook as parent). Restore, Delete forever and the 30-day purge handle them; Delete forever and purge remove the Artifact's folder.
4. **Media:** the `citadex-media` handler serves `artifacts/<id>/audio.wav` from that folder, with range requests so the player can seek. Follow the existing `sources` branch.
5. **Job:** the `save` stage writes the files and the row, and calls `recordActivity(notebookId)`.
6. **IPC and bridge:** `artifacts.list`, `artifacts.getPodcast`, `artifacts.rename`, `artifacts.trash`, plus an `artifacts:changed` event fired when one is saved, renamed or trashed. Follow the existing channel pattern in `shared/citadex.ts`.

## Acceptance criteria

- [x] Tests (temporary database and storage root):
  - the `save` stage creates one Artifact with all three files and records activity, and running it again reuses the row;
  - list, get, rename and trash work;
  - Trash lists, restores and deletes forever (the folder is removed);
  - the media handler serves the audio with a range.
- [x] `npm run check` passes.
- [x] (Reviewer) A real 5-minute Deep Dive in the dev app leaves one podcast Artifact. Its `audioUrl` plays through `citadex-media`, and the Notebook moves to the top of Recent.

## Out of scope

The Podcast view and the Outputs list UI (CIT-84). The Linked Chat. Video Artifacts.

## Comments

### 2026-11-10T22:07:12Z · Claude Code

Rewritten for Higgs Audio v3 4B, which the owner picked over VibeVoice on 2026-11-11 (CIT-118, `docs/MODELS.md`). Was "VibeVoice in Host order".

### 2026-11-10T23:05:00Z · Claude Code

Split: voicing moved to CIT-165 and CIT-166; this ticket keeps saving the Artifact. Status back to Backlog until CIT-166 is Done.

### 2026-11-11T03:18:46Z · Muhammad Hasham Qazi

**Review 2026-11-11: passed.** gpt-6.1-sol, effort high, one run.
- Migration with an `artifacts` table (`job_id` unique); `main/artifacts.ts` with list, getPodcast, rename, trash and savePodcast (temporary folder then rename; reuses the row for the same job); a `save` stage after assembly; Trash list, restore, delete forever and purge, which remove the folder; `citadex-media://artifacts/<id>/audio.wav` through the shared range-aware response; the IPC, bridge and `artifacts:changed` event.
- `npm run check`: 1,069 of 1,069 pass (1,071 with CIT-175).
- Real runs (jobs `214f4241…` and `6faccde9…`):
  - each left one podcast Artifact ("Deep Dive · 2 Sources", 352 s and 447 s), with the Line-up snapshot (Voice and Role names), 61 transcript lines and 65 report Units;
  - a range fetch of the audio returns 206 with `bytes 0-99/21438764`;
  - Golden set moved to the top of Recent.
