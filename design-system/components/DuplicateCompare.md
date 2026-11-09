# DuplicateCompare

Two Sources side by side, so the person can decide whether the newer one duplicates the older: "Keep both" or "Replace".

- Shown in a Dialog titled "Possible duplicate", opened from a Source's "Possible duplicate" Badge.
- Provide `older` and `newer`, each with `title`, its Bibliographic details, `notebooks: string[]` (names) and `added`. Also provide `onKeepBoth` and `onReplace`.
- **Rows:** Title, Authors, Year, Venue, DOI, Pages, Notebooks and Added. Each row has its label, the older value (column "Already in Library") and the newer value (column "New").
- **Differences:**
  * A row whose values differ shows a neutral Badge "Differs" after its label, with both values in `ink`.
  * Matching rows show their values in `ink-muted`, with no mark.
  * So a difference reads by word and weight, never by colour alone.
- **Empty values** show "—".
- **Footer:**
  * a ghost "Cancel";
  * "Keep both" (tonal), which never asks again about this pair;
  * "Replace" (`danger`).

  Under the buttons, a one-line hint: "The new Source takes over 3 Notebooks. The older one goes to Trash."

## Reference

- **Built on:** `app/src/renderer/src/components/DuplicateCompare.tsx` (new), inside the app's Dialog/Sheet, with Badge and Button.
- **Layout:**
  * A `table` with a visually hidden `caption`: "Comparison of the two Sources".
  * Column headers are "Already in Library" and "New"; each row's label is its row header.
  * At or above `bp-compact`: three columns, with the labels in `text-meta` `ink-muted`.
  * Under `bp-compact`: each row stacks the label, then "Already in Library: …", then "New: …".
- **Styles:**
  * Rows have padding `space-3 0`, divided by `hairline` `line`.
  * Values are `text-body` and wrap anywhere, since DOIs and URLs are long.
- **Motion:** only the Dialog's own.
