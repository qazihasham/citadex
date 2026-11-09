---
id: CIT-93
title: "M1.5 · Notes: Add note, the editor, autosave, side by side with the Chat"
status: Backlog
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-69, CIT-75, CIT-89]
blocks: [CIT-99]
related: []
duplicate_of: null
created: 2026-11-08T23:33:11Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:33:11Z
---

# M1.5 · Notes: Add note, the editor, autosave, side by side with the Chat

## What to build

**Creating:** "Add note" in the Studio makes a blank Note in the Artifacts list.

**Opening:** a Note opens instantly in the centre view in the NoteEditor. On screens 1280px or wider it can open beside the open Chat, in two columns; below that it replaces the Chat, with Back.

**Saving:** content is stored as Markdown and saved 500 ms after typing stops, with "Saved" shown.

**Title and deleting:** the title comes from the first heading, or "Untitled note", and can be renamed. A Note is deleted to Trash and restored like other Artifacts.

## Acceptance criteria

- [ ] Notes module: create, save, load (Markdown unchanged), rename and delete to Trash, tested against a real temporary database.
- [ ] Screen tests:
  * Add note.
  * Typing then autosave.
  * Reopen shows the same content.
  * Side by side at 1280px, replace with Back at 900px.
  * Delete and restore.
- [ ] `npm run check` passes. (Reviewer) Screenshots at 900 and 1280px.

## Comments

None.
