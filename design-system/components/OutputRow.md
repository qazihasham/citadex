# OutputRow

Something Studio made, or is making: tool icon, title, meta, and actions.

- Provide `title`, `meta` ("8:22 · Explainer · 1 source · 2d ago"), `icon`, `color` (the hue of the tool that made it), `playable`, `onPlay`, `onMenu`, optional `actions` for a row-specific Menu, and `pending` while it generates.
- Pending rows show a spinner in the tile, "Generating · usually a few minutes", and a soft highlight that sweeps across the whole row (1.6s, linear, stops under reduced motion). The row is `aria-busy` until it is ready.
- New rows slide in at the top of the list (420ms, ease-out).
- **Job state** (a long job such as a Deep Dive Audio): pass `job` = `{ step, progress?, state }` instead of `pending`.
  - Job rows control their Job like JobRow does (owner, 2026-11-17): **one quick action** in the end slot beside the ⋯ menu, and the rest in the ⋯ menu ("More options for {title}"). Reordering stays in the Queue manager. Pass `onJobAction(action)` with `pause`, `resume`, `cancel`, `remove` or `retry`.
  - `state: 'queued'`: the meta line says "Queued", with no Progress. No quick action. Menu: Pause, then a separator, then Remove.
  - `state: 'running'`: the meta line is the current step in words ("Writing the script · step 2 of 4", "Voicing · 6 of 15 minutes"), with a Progress bar under the row text when `progress` (0–1) is known. Quick action: a `pause` IconButton, "Pause {title}". Menu: Pause, then a separator, then Cancel.
  - `state: 'waiting'`: the meta line says what it waits for ("Waiting for the chat to finish"), no Progress. Same quick action and menu as running.
  - `state: 'paused'`: the meta line says "Paused", with a `pause` Icon before the words and no Progress. Quick action: a `play` IconButton, "Resume {title}". Menu: Resume, then a separator, then Remove.
  - `state: 'failed'`: a `danger` Badge "Failed", the meta line says what went wrong in `ink-muted` ("Voicing stopped: the audio engine closed. Your script is kept."), and a tonal "Retry" Button that resumes from the last completed stage. Menu: Retry, then a separator, then Remove.
  - `state: 'cancelled'` rows are removed, not shown.
  - `state: 'done'`: the whole row opens the output through `onOpen`; controls in the end slot keep their own action; `aria-busy` is removed.
- **Artifact menu** (owner, 2026-11-18): every finished Artifact row has the same ⋯ menu shape: Rename, then that kind's exports and actions, then a separator and Delete. Podcast: Rename · Export MP3 · Delete. Slides: Rename · Export as PPTX · Export as PDF · Make video · Delete. Video: Rename · Export MP4 (one row per format it has) · Make 9:16 version (or 16:9, when only one exists) · Delete. Offer only actions the app already has; the ⋯ is `control-xs` on every row, done or running, so rows never change size.
- Quick-action Tooltips say just the verb ("Pause", "Resume"); the accessible name adds the title (IconButton `context`).

## Reference

- **Built on:** [OutputRow.tsx](../../app/src/renderer/src/components/OutputRow.tsx); AppIcon, Spinner, Badge, Progress, Button and IconButton from the app's components.
- **Layout:** a grid `28px tile · body · end`, `align-items: center`, `gap: space-3`, `min-height: control-lg` (48px), padding `space-2 space-3`, rows flush. The body is a column with no gap: title in `label` (0.875rem, 500, `ink`, line-height 1.3) and meta in `caption` (0.75rem, `ink-subtle`, line-height 1.35), each one line with an ellipsis. The tile is centred on the two-line body, so its centre sits between the two lines; with one line it centres on that line.
- **Job state markup:** the body gains a third line under meta: the Progress bar (`role="progressbar"`, `aria-valuenow` in percent, `aria-label="{title} progress"`), full body width, 4px tall, `radius-pill`, track `surface-4`, fill `accent`. The end slot holds the quick action (a Pause or Resume IconButton at `control-xs` with a 16px icon, or the Retry Button), then the ⋯ IconButton, the same as JobRow.
- **Job state styles:** the row grows to fit the bar (`min-height` 64px) and keeps its 28px tile. The pending sweep runs while `running` and `waiting` too. Step text uses `caption` (0.75rem) in `ink-muted`, one line, ellipsis.
- **Motion:** the Progress fill moves with `transform: scaleX()` over 300ms `cx-ease-out` when the value changes; step text swaps instantly. Reduced motion: the fill jumps, the sweep stops.
- **Keyboard and ARIA:** the row is `aria-busy` while queued, running or pending. Step changes are announced through a polite live region on the step line, at most once per step (not on every progress tick). Quick actions are named "Pause {title}", "Resume {title}" and "Retry {title}" (their Tooltips say only "Pause", "Resume"); done titles are named "Open {title}".
