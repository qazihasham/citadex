---
id: CIT-89
title: "DS · NoteEditor and rendered equations"
status: Todo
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
updated: 2026-11-09T23:51:06Z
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


## Facts

* **Specs (written 2026-11-10):**
  * `design-system/components/NoteEditor.md`
  * `design-system/components/Equation.md`
* **Packages** (exact versions; add them to `app/package.json` with `npm.cmd install --save-exact`; this run has network access):
  * `@tiptap/react@3.33.0`, `@tiptap/starter-kit@3.33.0`, `@tiptap/markdown@3.33.0` (MIT)
  * `katex@0.19.1` (MIT)
* **KaTeX CSS:** through `@import` in `app/src/renderer/src/global.css` (AGENTS.md: never import CSS from TypeScript). Its fonts must be bundled locally; no network fetch.
* **CitationChip** exists (`components/CitationChip.tsx`). The NoteEditor renders chips through `renderCitation(id)` from a `[[cite:<id>]]` marker.
* **Data:** none. Saving is the `onSave` callback. Notes storage is CIT-93.

## Acceptance criteria

- [ ] Matches the specs and appears in the gallery: an empty Note, a Note with headings, lists and a saved answer with chips, and an equation block.
- [ ] Tests:
  * Markdown round-trip, so what's saved equals what's loaded for headings, lists, links, quotes and chip markers.
  * Shortcuts.
  * Autosave debounce.
  * Chip hover and click inside the editor.
- [ ] No network fetch for fonts. `npm run check` passes.

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

None.
