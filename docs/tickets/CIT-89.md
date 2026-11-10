---
id: CIT-89
title: "DS · NoteEditor and rendered equations"
status: Done
labels: [Feature, design-system, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-59]
blocks: [CIT-93, CIT-105]
related: []
duplicate_of: null
created: 2026-11-08T23:32:48Z
started: 2026-11-10T00:42:59Z
completed: 2026-11-10T01:12:50Z
canceled: null
updated: 2026-11-10T01:12:50Z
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

- [x] Matches the specs and appears in the gallery: an empty Note, a Note with headings, lists and a saved answer with chips, and an equation block.
- [x] Tests:
  * Markdown round-trip, so what's saved equals what's loaded for headings, lists, links, quotes and chip markers.
  * Shortcuts.
  * Autosave debounce.
  * Chip hover and click inside the editor.
- [x] No network fetch for fonts. `npm run check` passes.

## Notes for the implementer

Use only design-system tokens; no literal colours, sizes, spacing, radii, shadows, durations or easings. If a token is missing, stop and report it.

## Comments

### 2026-11-10T01:12:50Z · Muhammad Hasham Qazi

**Review: passed after three Codex runs.** Implementer: Codex `gpt-6.1-sol`, effort `high`.

- **Runs:**
  * Run 1 stopped about halfway.
  * A fresh run 2 finished most of the rest with 3 tests failing.
  * Run 3 resumed run 2 and fixed them.
  * Last copy and scroll fix: `gpt-6-luna`, effort `high`, ephemeral.
- **Built:**
  * NoteEditor (TipTap 3.33.0, Markdown in and out): shortcuts, Ctrl+B/I/K with a link popover, a selection toolbar with roving focus, debounced save plus save on blur or unmount, retry on failure, a quiet Saving/Saved status, live CitationChips stored as `[[cite:id]]` atoms, and `$…$` / `$$…$$` equations.
  * Equation (KaTeX 0.19.1, MathML kept, raw-LaTeX fallback with a Tooltip).
  * KaTeX fonts are bundled locally, and the CSP gains `font-src 'self'`.
  * IconButton gets `size="xs"`.
- **Design system:**
  * Claude added the `control-xs` token (28px), with its usage rule in BRAND.
  * Codex documented IconButton's `xs` size in `IconButton.md`.
- **Sent back (fixed):**
  1. Typed equations saved extra `$` delimiters.
  2. Tab in the selection toolbar focused the container, not Bold.
  3. The toolbar buttons were too tall.
  4. The placeholder was "Untitled Note"; it's now "Untitled note".
  5. Block equations showed a stray vertical scrollbar.
- **Checked:** read the code. `npm run check` run by Claude: 79 files, 737 tests passed. Gallery screenshots at 1100px.
