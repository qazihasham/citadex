---
id: CIT-89
title: "DS · NoteEditor and rendered equations"
status: Backlog
labels: [Feature, design-system, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-59]
blocks: [CIT-93, CIT-105]
related: []
duplicate_of: null
created: 2026-11-08T23:32:48Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:32:48Z
---

# DS · NoteEditor and rendered equations

## What to build

* **NoteEditor:**
  * Built on TipTap 3.33.0 (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/markdown`, all MIT), with Markdown in and Markdown out.
  * Markdown shortcuts: `# `, `- `, `1. `, `> ` and `**bold**`.
  * Ctrl+B, Ctrl+I and Ctrl+K (link).
  * A small toolbar over selected text.
  * CitationChips inside the text, still live: hover and click work.
  * A quiet "Saving…" then "Saved" state, with autosave 500 ms after typing stops (the save callback comes from outside).
  * It opens instantly, with no layout jump.
* **Equation style:** LaTeX rendered with KaTeX 0.19.1 (MIT), with its fonts shipped locally (offline). Used inline and as blocks.

Claude writes NoteEditor.md and the equation style first.

## Acceptance criteria

- [ ] Matches the specs and appears in the gallery: an empty Note, a Note with headings, lists and a saved answer with chips, and an equation block.
- [ ] Tests:
  * Markdown round-trip, so what's saved equals what's loaded for headings, lists, links, quotes and chip markers.
  * Shortcuts.
  * Autosave debounce.
  * Chip hover and click inside the editor.
- [ ] No network fetch for fonts. `npm run check` passes.

## Comments

None.
