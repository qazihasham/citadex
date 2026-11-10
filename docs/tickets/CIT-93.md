---
id: CIT-93
title: "M1.5 · Notes: Add note, the editor, autosave, side by side with the Chat"
status: Done
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-69, CIT-75, CIT-89, CIT-130]
blocks: [CIT-99, CIT-134]
related: []
duplicate_of: null
created: 2026-11-08T23:33:11Z
started: 2026-11-10T02:08:34Z
completed: 2026-11-10T02:25:27Z
canceled: null
updated: 2026-11-10T02:25:27Z
---

# M1.5 · Notes: Add note, the editor, autosave, side by side with the Chat

## Goal

The owner can write their own Notes in a Notebook. A Note opens instantly, saves itself, and on wide screens sits beside the Chat.

## Facts

* **Layout, not pixel spec:** the specs give the general layout. Follow the components and tokens.
* **Data:** the CIT-130 `workspace.*Note*` API (`listNotes`, `createNote`, `getNote`, `saveNote`, `renameNote`, `deleteNote`).
* **Editor:** **NoteEditor** (CIT-89, `design-system/components/NoteEditor.md`). Give it `markdown`, `title`, `onTitleChange` (which calls `renameNote`) and `onSave` (which calls `saveNote`; NoteEditor already debounces by 500 ms and shows "Saving…" / "Saved").
* **Where:** `app/src/renderer/src/Notebook.tsx`.
  * The Studio panel's Artifacts `PanelSection` (around line 424) gets an action: a ghost small Button "Add note".
  * Notes list above the jobs in the same section as **OutputRow**s: icon `note`, colour `slate`, title, and meta "Edited Mar 18, 2026" (from `updated`).
  * Clicking a Note's row opens it. (Rename and Delete moved to CIT-134.)
* **Centre view:**
  * Opening a Note shows it in the centre column, where the Chat or the SourceViewer goes today (around line 384).
  * At or above the `bp-panel-expanded` breakpoint (1280px), the Note opens **beside** the open Chat in two columns, Chat first. Each column takes half, and the Note has a close IconButton labelled "Close note".
  * Below 1280px the Note **replaces** the Chat, with a Back IconButton ("Back to the Chat").
  * Use the existing breakpoint token; if a Tailwind variant for it is missing, add it in `global.css` from the token.
* **Instant open:** fetch the Note with `getNote` before mounting NoteEditor. Keep the last opened Note's Markdown in memory so reopening it shows no loading state. NoteEditor mounts with its content.
* **New Note:** "Add note" creates the Note, opens it, and focuses the editor.

## Acceptance criteria

- [x] Screen tests (fake bridge) cover:
  * Add note creates, opens and focuses
  * typing calls `saveNote` once after the debounce
  * reopening shows the same content
  * at 1280px the Note sits beside the Chat; at 900px it replaces the Chat and has Back
- [x] `npm run check` passes (from `app/`).
- [x] (Reviewer) Screenshots at 900 and 1280px.

## Out of scope

Save to note from Chat answers (CIT-99). Turning a Note into a Source (CIT-106).

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-10T02:25:27Z · Muhammad Hasham Qazi

**Review: passed on the third run.** Implementer: Codex `gpt-6.1-sol`, effort `high`, three runs.

- **The runs:**
  * Run 1 built "Add note", then stopped with a failing test.
  * Run 2 failed on the same test.
  * Claude then moved Rename, Delete and Undo to CIT-134 and gave run 3 debugging steps. Run 3 found the cause: JSDOM's resize handles took focus away from the stubbed editor. It fixed the test and finished the layout.
- **Built:**
  * "Add note" in the Artifacts section creates, opens and focuses a Note. Notes list as `note`/`slate` OutputRows with "Edited {date}".
  * At 1280px and wider, the Note opens beside the Chat in two equal columns, with "Close note".
  * Below 1280px it replaces the Chat, with "Back to the Chat".
  * Saves go through NoteEditor's debounce to `saveNote`. Title changes call `renameNote`.
  * Reopening a Note uses its cached Markdown.
  * NoteEditor gains an `autoFocus` prop.
- **Checked:**
  * Read the diff. `npm run check` run by Claude: 81 files, 764 tests passed.
  * In the dev app, Claude added a Note to the Golden set Notebook and typed into the real editor. It saved ("Review notes").
  * Screenshots at 1280 and 900px.
  * The test Note is still in the Golden set Notebook, for the owner's cleanup list.
