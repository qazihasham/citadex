---
id: CIT-99
title: "M1.5 · Save to note: new Note or append, with live citations"
status: Done
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-79, CIT-93, CIT-138]
blocks: [CIT-106]
related: []
duplicate_of: null
created: 2026-11-08T23:33:57Z
started: 2026-11-10T04:34:04Z
completed: 2026-11-10T04:50:54Z
canceled: null
updated: 2026-11-10T04:50:54Z
---

# M1.5 · Save to note: new Note or append, with live citations

## Goal

A good Chat answer can be kept in a Note, with its citation chips still live, and added to over time.

## Facts

* **Layout, not pixel spec:** the specs give the general layout. Follow the components and tokens.
* **Data (CIT-138):** `workspace.saveAnswerToNewNote(messageId)`, `appendAnswerToNote(messageId, noteId)` and `noteCitation(id)`, plus `listNotes`.
* **ChatMessage** (`design-system/components/ChatMessage.md`) gains an `actions` slot for `done` answers (spec updated 2026-11-10).
  * Add it to `components/ChatMessage.tsx` and to the gallery.
* **The action:** a ghost `sm` Button "Save to note" with a `note` Icon opens a **Menu**:
  * "New note"
  * a separator
  * up to 8 existing Notes by title, newest first, under the header "Add to a note"

  It sits under each finished answer in `Notebook.tsx`.
* **After saving:**
  * a Toast "Saved to {Note title}" with an "Open" action that opens the Note (CIT-93's open logic);
  * refresh the Notes list.
* **Live chips in Notes:** pass NoteEditor's `renderCitation={id => <CitationChip …/>}`, fetching each chip's data with `noteCitation(id)` (cache by id).
  * Hover shows the quote.
  * A click opens the Source viewer at that page with the quote highlighted, as Chat chips do (`openSource` / `openAt` in `Notebook.tsx`).
  * A marker whose data returns null renders as plain text "[source unavailable]".
* **Tests:** stub NoteEditor in Notebook screen tests (AGENTS.md › Rules), but test the `renderCitation` callback directly.

## Acceptance criteria

- [x] Screen tests (fake bridge) cover:
  * Save to note → New note calls `saveAnswerToNewNote` and shows the Toast; Open opens the Note
  * appending to an existing Note
  * `renderCitation` renders a CitationChip with the fetched quote, and its click opens the Source viewer at the page
  * the unavailable fallback
- [x] `npm run check` passes (from `app/`).
- [x] (Reviewer) In the dev app, save a golden-set answer to a new Note and check the chips there hover and open.

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-10T04:50:54Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6.1-sol`, effort `high`. The first run stopped part-way when the ChatGPT plan's usage limit was reached. After the limit reset, a fresh continuation run finished it. There were no fix rounds.

- **Built:**
  * ChatMessage has an `actions` slot. A "Save to note" Menu offers New note, or adding to one of up to 8 existing Notes.
  * A Toast "Saved to {title}" with Open.
  * NoteEditor's `renderCitation` draws live CitationChips from `noteCitation(id)` (cached). A click opens the Source viewer at the page. An unavailable marker shows "[source unavailable]".
- **Checked:**
  * Read the code. `npm run check` run by Claude: 85 files, 824 tests passed.
  * In the dev app, Claude saved the golden-set answer "How accurate was the stress classifier trained on WESAD?" to a new Note. The Note shows the heading, the answer and two chips, and clicking a chip opened the Source viewer at page 1 beside the Note.
- **Nits, not sent back:**
  * The chip label shows "OPEN ACCESS", the Source title stored with this older answer before AI titles existed.
  * The Note title field cuts off long titles in a narrow column.
- **Test data:** this Note is still in the Golden set Notebook, for the owner's cleanup list.
