# SetupCheck

One check on the first-run Setup screen (and its later "Check again" view): what is being checked, whether it passed, and on failure how to fix it.

- Provide `title` ("Graphics card", "Model files", "Audio engine"), `status` (`waiting`, `running`, `passed`, `failed`), `detail` (one line: "RTX 4070 · 12 GB", "Checking 7 of 12 files") and, when `failed`, `fix` (what to do, in a sentence; one line per item when there are several, such as each missing model file with its full path, and line breaks are kept) and an optional `action` (`{ label, onClick }`, such as "Choose folder" or "Check again").
- The status always shows as an icon and a word, never colour alone: Waiting, Checking, Passed, Failed.
- Checks sit in a List, in the order they run. A failed check doesn't stop the ones after it from running, unless they depend on it; those stay `waiting` with the detail "Waits for {title}".

## Reference

- **Built on:** Tailwind token classes; Icon, Spinner and Button from the app's components (`app/src/renderer/src/components/SetupCheck.tsx`). A row variant in the ListRow family, not a ListRow itself: it has a status column and an optional fix block.
- **Markup:** `li` in a `ul` (inside the List). A grid: a 20px status icon · the body (title `p`, detail `p`) · the status word. When failed, a fix block spans the body and end columns under them: the `fix` text `p` and the action Button.
- **Styles (tokens only):**
  - Row: `grid-template-columns: 20px minmax(0,1fr) auto`; gap `space-3`; padding `space-3` `space-4`; `min-height` 64px; square rows divided by `line` hairlines like ListRow.
  - Title `label` size in `ink`; detail `caption` size in `ink-subtle`, one line, ellipsis.
  - Status icon and word: `pending` Icon + "Waiting" in `ink-subtle`; 16px Spinner + "Checking" in `ink-muted`; `check-circle` + "Passed" in `ink-muted`; `x-circle` in `ink-muted` + a `danger` Badge "Failed".
  - Fix block: `space-2` above, `body` size in `ink`; the action is a tonal Button at `control-md`, `space-3` below the text.
- **States:** the row itself isn't interactive (no hover); only the action Button is. Focus: the Button's solid 2px `accent` ring. The row is `aria-busy="true"` while `running`.
- **Motion:** status changes swap instantly; the Spinner obeys reduced motion. Nothing else moves.
- **Keyboard and ARIA:** only the action Buttons take focus. The list has a polite live region that announces each check's result once ("Graphics card: passed"), not every detail update.
