# SourceRow

A source in the Sources panel: file-type icon, file name, and a checkbox that includes it in answers and Studio outputs.

- Provide `name`, `icon` (`doc` for PDF and DOCX, `slides` for PPTX, `spreadsheet` for XLSX), and `checked`/`onChange` or `defaultChecked` (on by default).
- Long names truncate with an ellipsis; the full name is the accessible label.
- Optional `yourNote` marks a Source made from a Note: a 16px `note` Icon in `ink-muted` right after the name, with `space-1` separation, wrapped in a Tooltip with the accessible name "Your note", as in LibraryRow. The name truncates before the mark, which never wraps or hides.
- `status` shows where an import is: `queued`, `reading`, `indexing`, `ready` (default) or `failed`. Only a `ready` Source can be ticked.
- `progress` (optional, while `reading`): pages or slides done and the total, shown as words.
- `enriching` (optional, on a `ready` Source): `{ step, done, total }`, e.g. `{ step: 'figures', done: 3, total: 12 }`. The meta line reads "Enriching · figures 3 of 12", and a 16px Spinner sits in the end slot just before the tickbox. The file icon and the tickbox stay unchanged and enabled, because the Source can already be used. The meta line has a Tooltip: "You can use this Source now. Adding equations, tables and figure descriptions." No Badge.
- `error` (with `failed`): one sentence saying what went wrong, and `onRetry`.
- `disabledReason`: when the tickbox can't be used, why ("Available when indexing finishes"). The tickbox stays visible, disabled, and the reason shows in a Tooltip and as the row's meta line.
- `notebookOnly` (with `path`): marks a Notebook-only Source with the `notebook-only` Icon right after its name. Its Tooltip reads "Notebook-only · read from {path}, not in your Library", and the same words are its accessible label, so the mark never relies on the icon alone.
- `changedOnDisk`: a warning Badge "Changed on disk" when a Notebook-only Source's file no longer matches what was indexed.
- `possibleDuplicate`: a warning Badge "Possible duplicate" on the meta line of a Library Source. With `onCompareDuplicate`, wrap the Badge in a button labelled "Compare possible duplicate"; activating it opens DuplicateCompare without opening or ticking the Source. Use the existing `rounded-pill` and `focus-visible:focus-ring` token classes on the button.
- `actions` (optional): a ⋯ Menu for the row (in the Notebook: Rename, Remove from Notebook). Its trigger is the `more` IconButton, labelled "Options for {name}".
- `missingOnDisk`: a Notebook-only Source whose file isn't at its path. No Badge; the meta line reads "File not found", and the ⋯ Menu offers "Locate file…".
- **Pick lists** (a SourceRow with a checkbox and no `onOpen`, as in the Deep Dive sheet): the whole row is the hit target. Clicking the icon or name toggles the checkbox, and the row's hover fill shows it is clickable. With `onOpen`, the name opens the Source and only the box toggles.
- At most one Badge per row: `failed` shows "Failed", otherwise "Changed on disk" for a changed Notebook-only Source, otherwise "Possible duplicate" when set on a Library Source. Missing files keep their "File not found" meta without a Badge. The Badge starts the meta line under the name (never in the end slot), so the name keeps the row's width. The Notebook-only mark is an icon, not a Badge, so it shows alongside either.

## Reference

- **Built on:** `app/src/renderer/src/components/SourceRow.tsx`; the app's Checkbox (Radix Checkbox) for the tickbox, Tooltip, Badge, Spinner and IconButton; layout in Tailwind token classes.
- **Markup:** `div.cx-srcrow` (a grid: icon · body · end) where the body holds the name (`p`, one line, followed by the Notebook-only mark when set: a 16px `notebook-only` Icon in `ink-muted`, `space-1` after the name, wrapped in a Tooltip trigger with `role="img"` and its label; the name truncates before the mark, which never wraps or hides) and, when there is something to say, a meta line (`p`, one line). The meta line starts with the Badge (if any), `space-2` before its text. The end slot holds, in order: the `actions` Menu (if any), a Retry IconButton (`failed` only), then the tickbox. The tickbox's accessible name is "Include {name}".
- **Styles (tokens only):** `grid-template-columns: 20px minmax(0,1fr) auto; gap: space-3; align-items: center; min-height: 44px` (56px when a meta line shows); padding `space-2` `space-3`; `radius-md`. Name `label` size (0.875rem, 500, `ink`); meta `caption` size (0.75rem, `ink-subtle`). The file-type Icon is 20px `ink-muted`. Inside a Panel the row extends `space-3` past the content edge (as today's reference).
- **States:**
  - `ready`: as today. Hover: `hover` wash. Unticked rows keep `ink` text; the tickbox carries the state.
  - `queued`: Icon in `ink-subtle`, meta "Queued", tickbox disabled with reason.
  - `reading`: a 16px Spinner replaces the file Icon; meta "Reading · 4 of 18 pages" (slides or sheets for PPTX and XLSX; just "Reading" without `progress`). Tickbox disabled.
  - `indexing`: Spinner; meta "Indexing". Tickbox disabled.
  - `failed`: file Icon in `ink-subtle`; Badge `danger` "Failed"; meta is `error` in `ink-muted`; Retry IconButton (`retry`, label "Retry {name}"). Tickbox disabled with reason "Import failed".
  - Disabled tickbox: `surface-3` box, no press; the whole row stays readable.
  - Focus: the tickbox's (and Retry's) solid 2px `accent` ring.
- **Motion:** status changes swap instantly (no animation on frequent state changes); the tickbox keeps its 220ms check draw. Spinner obeys reduced motion.
- **Keyboard and ARIA:** Tab reaches the Possible duplicate button when present, then the ⋯ Menu, then Retry, then the tickbox. Enter or Space on the Possible duplicate button calls `onCompareDuplicate`; Space on the tickbox toggles it. The row is `aria-busy="true"` while `queued`, `reading` or `indexing`. Other Badges are plain text.
- **Enriching:** the meta text uses the row's usual meta style (`caption`, `ink-subtle`) and is the Tooltip trigger (`tabIndex=0`). The Spinner (size 16, label "Enriching") goes in the end slot after the Menu and before the tickbox. A `failed` status wins over `enriching`.
