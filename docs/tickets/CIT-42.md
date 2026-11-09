---
id: CIT-42
title: "M1 · Studio › Deep Dive Line-up picker"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-39, CIT-41, CIT-81, CIT-116, CIT-123]
blocks: [CIT-85]
related: [CIT-54]
duplicate_of: null
created: 2026-11-08T11:59:54Z
started: 2026-11-10T01:07:00Z
completed: 2026-11-10T01:40:00Z
canceled: null
updated: 2026-11-10T01:40:00Z
---

# M1 · Studio › Deep Dive Line-up picker

## Goal

In the Deep Dive Sheet, the owner sees the Line-up taken from the Default Line-up and can change it for this podcast only. "Generate now" sends it with the job. Spec: CIT-25.

## Facts

* **Layout, not pixel spec:** the specs give the general layout. Follow the components and tokens.
* **Where:** the Deep Dive Sheet built in CIT-81 (`app/src/renderer/src/Notebook.tsx` or the Sheet component CIT-81 made). Add a "Line-up" group after Length.
* **Copy the Settings Line-up:** `app/src/renderer/src/Settings.tsx` lines 148–175. It has a "Hosts" label, a SegmentedControl from `lineUp.hostCountOptions()` with disabled options and reasons, the hint line, then a `List` of **HostRow** (`design-system/components/HostRow.md`; VoicePicker inside, CIT-116) with `usedBy`.
  * Voice previews use `useVoicePreview` (`app/src/renderer/src/useVoicePreview.ts`). Stop any preview when the Sheet closes or a Host is removed.
* **State:** this podcast's Line-up lives in the Sheet's state, using the CIT-123 module `app/src/shared/podcast-line-up.ts`:
  * `lineUpFromDefault`, `withHostCount`, `withHostVoice`, `withHostRole` and `resetHost`
  * data from `lineUp.getDefault()`, `voices.list()` and `roles.list()`
  * Never call `lineUp.setHost` or `setHostCount` here, because those change Settings.
* **Each HostRow** has `actions=[{ label: 'Reset to default', onSelect }]`.
* **Generate now** sends `lineUp` in `jobs.startDeepDive(notebookId, { minutes, sourceIds, lineUp })`.

## Acceptance criteria

- [x] Screen tests (fake bridge):
  * the Sheet opens with the Default Line-up
  * changing count, Voice and Role calls no `lineUp.set*`
  * choosing a used Voice swaps
  * Reset to default restores that slot
  * a disallowed count is disabled with its reason
  * Generate now sends the edited Line-up
- [x] `npm run check` passes (from `app/`).
- [x] (Reviewer) Screenshots of the Sheet at 375, 900 and 1280px.

## Out of scope

The job's stages (CIT-82, CIT-83). Changing the Default Line-up.

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-08T22:19:12Z · Muhammad Hasham Qazi

M1's core is now planned (spec CIT-54). This ticket is unblocked once CIT-81 (Studio panel and Deep Dive Sheet) is done; moved from Backlog to Todo with that as its blocker. Ignore the "not ticketed yet" note in the description.

### 2026-11-10T01:40:00Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6.1-sol`, effort `high`, one run, no fix rounds.

- **Built:** the Deep Dive Sheet has a "Line-up" group: the Hosts count (with disabled reasons), then a HostRow per Host with a VoicePicker, previews, a Role, and "Reset to default" in the ⋯ menu.
  * State is local, using the CIT-123 rules, and never calls `lineUp.set*`.
  * Previews stop on close and when a Host is removed.
  * "Generate now" sends the edited Line-up.
- **Checked:**
  * Read the diff. `npm run check` run by Claude: 68 files, 602 tests passed.
  * Dev-app screenshots of the Sheet at 1280, 900 and 375px. There's no sideways scroll at 375.

