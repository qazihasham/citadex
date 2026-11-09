# NoteEditor

The person's own writing, in the centre view: a fast rich-text editor that saves itself as Markdown.

## Props

- `markdown`: the initial text.
- `onSave(markdown)`: called 500 ms after typing stops, and also on blur or unmount when there are unsaved changes.
- `title` and `onTitleChange`.
- `renderCitation(id)`: renders a live CitationChip.

## Writing

- **Markdown shortcuts:** `# `, `## `, `- `, `1. `, `> `, `**bold**`, `*italic*` and backtick code.
- **Keys:** Ctrl+B, Ctrl+I and Ctrl+K. Ctrl+K opens a small popover with a URL field for a link.
- **Equations:** `$…$` inline and `$$…$$` as a block, rendered in the [Equation](Equation.md) style.
- **Selection toolbar:** a small floating toolbar over selected text, with Bold, Italic, Link, Heading and Quote IconButtons.
- **Empty Note:** the placeholder reads "Start writing, or type # for a heading".

## Saving

- A quiet status at the top right reads "Saving…" while a save runs, then "Saved". It hides after 2 s with no change.
- A failed save shows "Couldn't save. Retrying…" and retries on the same debounce. The text is kept.
- **Opening:** the Note's text is on screen at the first paint. There is no loading Skeleton and no layout jump, because the editor mounts with its content already set.
- The editor never runs grounding checks, so edited Notes are not re-verified.

## Citations

- Chips saved from a Chat answer stay live: they keep their hover card, and a click opens the Source viewer.
- They are atomic: one Backspace removes a whole chip, and their text can't be edited.
- In Markdown, a chip is stored as `[[cite:<citation-id>]]`.

## Reference

- **Built on:** TipTap 3.33.0 (`@tiptap/react`, `@tiptap/starter-kit` and `@tiptap/markdown`, all MIT), in `app/src/renderer/src/components/NoteEditor.tsx` (new).
  - A custom inline atom node renders `cite` chips with the app's CitationChip.
  - Equation nodes render with the Equation component.
  - The selection toolbar is TipTap's BubbleMenu with the app's IconButtons.
- **Layout:**
  - The column is `max-width: measure`, centred.
  - Padding is `space-6`, and `space-4` under `bp-compact`.
  - The title is a borderless input in `text-page-title`, `space-6` above the text.
  - The status sits top right in `text-caption` `ink-subtle`.
- **Text styles (tokens only):**
  - Body: `text-body-lg` in `ink`.
  - Headings: `text-sheet-title` for h1 and `text-card-title` for h2.
  - Lists: indented `space-6`.
  - Quotes: a `space-1` left border in `line-strong`, padding-left `space-4`, text `ink-muted`.
  - Links: `accent`, underlined.
  - Code: `font-mono` on `surface-2`, `radius-sm`.
  - Placeholder: `ink-subtle`.
- **Toolbar:**
  - `surface-3` with a `hairline` `line-strong` border, `radius-lg`, `shadow-pop`, padding `space-1` and `z-menu`.
  - IconButtons are 28px.
  - It appears with a `--dur-tooltip` opacity fade and no movement, because it shows often.
- **Focus:** the text area shows no focus ring, since it is the page's main text. The title input and the toolbar buttons do show one.
- **ARIA:**
  - The text area is `role=textbox` with `aria-multiline` and the label "Note text".
  - The status is a polite live region. It announces only "Saved" and errors, never "Saving…".
