---
id: CIT-81
title: "M1 · Studio panel and Deep Dive Sheet: length, Studio Source selection, start a job"
status: Done
labels: [Feature, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-61, CIT-78, CIT-121, CIT-122]
blocks: [CIT-42, CIT-82]
related: [CIT-115]
duplicate_of: null
created: 2026-11-08T22:18:36Z
started: 2026-11-09T23:42:00Z
completed: 2026-11-09T23:51:06Z
canceled: null
updated: 2026-11-09T23:51:06Z
---

# M1 · Studio panel and Deep Dive Sheet: length, Studio Source selection, start a job

## Goal

The Studio panel shows a Deep Dive Audio StudioTile that opens a Sheet. In it the owner picks a length and the Studio Source selection, then queues a Deep Dive job that appears in Artifacts. The Line-up picker is CIT-42, and the job's real stages are CIT-82 and CIT-83.

## Facts

* **Layout, not pixel spec:** the design-system specs and references here give the general layout. Follow the tokens and components; small differences from the reference look are fine.

* **Where:** `app/src/renderer/src/Notebook.tsx`.
  * The `studioPanel` is at about line 419. Today its "Studio tools" PanelSection holds a placeholder line, and the "Outputs" section lists jobs.
  * Rename that section to **Artifacts** (`docs/GLOSSARY.md`: avoid "output"). Its empty line stays "Artifacts you create will appear here."
  * Notebook Sources are in the `sources` state.
  * Screen tests are in `app/src/renderer/src/Notebook.test.tsx`; `window.citadex` is mocked there.
* **Components:** all are in `components/index.ts`; build only from them.
  * **StudioTile** (`design-system/components/StudioTile.md`): label "Deep Dive Audio", description "A conversation between Hosts about your Sources.", icon `play`, tool hue `cobalt`.
    * `disabledReason` "Add a Source first." when the Notebook has no Sources.
    * Lay tiles in the StudioGrid the spec describes (152px-minimum columns, `gap-2`).
  * **Dialog + Sheet** (`Dialog.md`, `Sheet.md`): title "Deep Dive Audio", `icon="play"`, `color="cobalt"`.
    * `Sheet.tsx` currently ignores `icon` and `color`. Make it render the tool's AppIcon in the header as the spec says.
  * **SegmentedControl** (`SegmentedControl.md`): label "Length", options 5, 10, 15, 20 and 30 min, default `DEFAULT_DEEP_DIVE_MINUTES` (all from `shared/deep-dive.ts`, CIT-122).
  * **Studio Source selection:** a field labelled "Sources" with a SourceRow per Notebook Source (`SourceRow.md`). Use the same status, `disabledReason` and checkbox behaviour as the Sources panel.
    * Load it with `workspace.studioSourceSelection` and save each change at once with `setStudioSourceSelection` (CIT-121).
  * **Footer:** one Button primary `lg` "Generate now". No "Generate later" and no estimate (owner, 2026-11-10).
    * "Generate now" is disabled while no ready Source is ticked, with the reason "Tick at least one Source".
* **Generate now** calls `jobs.startDeepDive(notebookId, { minutes, sourceIds })`, closes the Dialog, and the job shows in Artifacts through the existing state-change listener.
  * On error it shows a danger toast: "Could not start the Deep Dive. Try again."
* **Artifacts:** an OutputRow for a `deep-dive` job uses icon `play` and colour `cobalt`; other job types keep `doc`/`slate`.

## Acceptance criteria

- [x] Screen tests cover:
  * the tile is disabled with no Sources
  * the tile opens the Sheet with 10 min chosen
  * unticking a Source calls `setStudioSourceSelection` without it
  * "Generate now" is disabled when nothing is ticked
  * "Generate now" calls `startDeepDive` with the minutes and ticked ids, and the queued job appears in Artifacts with the cobalt `play` icon
  * the Studio panel section is titled "Artifacts"
- [x] The Sheet header shows the tool AppIcon, and the gallery Sheet example still renders.
- [x] `npm run check` passes (from `app/`).
- [x] (Reviewer) Screenshots at 375, 900 and 1280px: the Studio panel, and the open Sheet.

## Out of scope

The Line-up picker (CIT-42). The job's stages (CIT-82, CIT-83). Other Studio tools.

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-09T23:51:06Z · Muhammad Hasham Qazi

**Review: passed after one fix round.** Implementer: Codex `gpt-6.1-sol`, effort `high`. The fix ran on `gpt-6-luna`, effort `high`, in a fresh ephemeral session.

- **Built:**
  * `DeepDiveSheet.tsx`: Length (5–30 min, default 10), the Studio Source selection saved on every tick, and "Generate now" calling `jobs.startDeepDive` (a danger toast on error).
  * StudioGrid (the new `tile-min` token) with the Deep Dive Audio tile, disabled with no Sources.
  * Sheet header shows the tool's AppIcon.
  * The Outputs section is renamed Artifacts. Deep Dive rows use cobalt `play`.
- **Sent back (fixed):**
  1. At 375px the Length labels wrapped ("5 / min"). The options are now numbers under "Length (minutes)".
  2. There was a duplicate `./components` import.
- **Checked:**
  * Read the diff. `npm run check` run by Claude: 66 files, 585 tests passed.
  * One check run had a single flaky test failure while the dev app was running; three reruns all passed.
  * Screenshots in the dev app at 1280, 900 and 375px of the Studio panel and the open Sheet. There's no sideways scroll at 375 (scrollWidth 367).
