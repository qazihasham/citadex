# JobRow

One Job in the Queue: which tool, what it makes, which Notebook, where it is and how far along. Rows live in a **JobList**, which the user reorders by dragging or from the keyboard. Used by the Queue Sheet and the Queue manager (`docs/GLOSSARY.md` › Job, Queue, Queue manager).

- Provide `job` = `{ id, title, tool, notebook, state, step?, progress?, error? }`, `color` (the tool's hue), `icon` (the tool's icon), `onAction(action)`, and for the manager `expanded` + `details` (a slot for the step list).
- **Details toggle** (Queue manager only, when `onToggleExpanded` is given): an IconButton at `control-xs` in the end slot before the quick action, `chevron-down` / `chevron-up`, "Show details for {title}" / "Hide details for {title}", with `aria-expanded`. One row is expanded at a time.
- `state` is one of `running`, `waiting`, `queued`, `paused`, `failed`, `done`. The meta line reads:
  - running: the step in words, "Drawing Illustrations · Illustration 4 of 9", with a Progress bar under it when `progress` is known;
  - waiting: "Waiting for the chat to finish";
  - queued: "Queued · {Notebook}"; paused: "Paused · {Notebook}", with a `pause` Icon before the words;
  - failed: a `danger` Badge "Failed" and the error sentence in `ink-muted`;
  - done: "Done · {Notebook}"; the row opens the Artifact.
- **Row menu** (⋯, "More options"), only the actions that apply:
  - running: Pause, Cancel;
  - queued: Pause, Move up, Move down, Run next, Remove;
  - paused: Resume, Move up, Move down, Run next, Remove;
  - failed: Retry, Remove;
  - done: Open.
  Move up / Move down are disabled at the ends with no reason needed. Cancel and Remove sit last, after a separator.
- **One visible quick action** in the end slot, beside the ⋯: running → Pause (`pause` IconButton), paused → Resume (`play`), failed → Retry (tonal Button). Queued and done rows show only the ⋯.
- **Drag handle:** queued and paused rows start with a `drag` handle. Running, waiting, failed and done rows have no handle and reserve no space for one, so the tool tiles of draggable rows line up with each other, not with the running row.
- **JobList** holds rows in Queue order and calls `onMove(id, toIndex)`. Nothing can be dropped above the running row; the list itself never reorders without the user.
- A row never shows a time estimate.

## Reference

- **Built on:** the app's OutputRow layout (`OutputRow.md`), AppIcon, Icon, IconButton, Button, Badge, Progress and Menu; `@dnd-kit/core` 6.3.1 + `@dnd-kit/sortable` 10.0.0 (MIT) for pointer and keyboard sorting, with its own announcements replaced by the ones below.
- **Layout:** a grid `handle · 28px tile · body · end`. The handle column is `control-xs` (28px) wide on draggable rows and absent otherwise. `align-items: center`, `gap: space-3`, `min-height: control-lg` (48px; 64px when the Progress line shows), padding `space-2 space-3`, rows flush in a List (no hairlines), `radius-lg` for the hover and drag fills. Body: title in `label` (`ink`, one line, TruncatedText) and meta in `caption` (`ink-subtle`; `ink-muted` for step and error text), one line each with an ellipsis. Progress: as OutputRow's job line (4px, `radius-pill`, `surface-4` track, `accent` fill). End slot: quick action, then the ⋯ at `control-xs` with a 16px icon, pulled `space-2` into the corner.
- **Handle:** an IconButton-styled `button` at `control-xs`, `drag` Icon at 16px in `ink-subtle`, `cursor: grab` (`grabbing` while dragging), label "Reorder {title}". Its hit area reaches `touch-target` on touch screens. On pointer devices it shows at full strength on row hover and `:focus-within`, and at `ink-subtle` otherwise; it never disappears, so the row doesn't shift.
- **States:**
  - Hover (inside `@media (hover:hover) and (pointer:fine)`): `hover` fill, `--dur-press` `--ease-standard`.
  - Focus: the solid 2px `accent` ring on each control (`:focus-visible` only).
  - Dragging: the lifted row sits on `surface-2` with `shadow-pop` (it floats) and keeps full opacity; its empty slot stays open in the list. A `drop-line` (2px) `accent` line with `radius-pill` marks the landing place between rows, inset `space-3` from both sides.
  - Paused: title stays `ink`; the tile keeps its hue (paused is a state of the Job, not a disabled control).
  - Done: the whole row is a button named "Open {title}".
- **Motion:**
  - Lift: no scale. Lifting a row is frequent and direct manipulation; it follows the pointer 1:1 with no easing.
  - Siblings slide aside and the row settles on drop with `transform` over `dur-reorder` (200ms) `ease-out`.
  - Move up / Move down / Run next from the menu also slide (`dur-reorder`, `ease-out`), so the eye can follow where the Job went.
  - Keyboard reordering moves instantly (no animation on keyboard actions).
  - Progress fill: as OutputRow. Reduced motion: every slide becomes an instant swap; the fill jumps.
- **Keyboard and ARIA:**
  - The JobList is a `ul` labelled by its group ("Queued"); each row is an `li`.
  - Handle: Space or Enter lifts the row; ↑ and ↓ move it one place; Space or Enter drops; Esc puts it back.
  - The polite live region says "Lifted {title}, position 2 of 5", "Moved to position 3 of 5", "Dropped {title} at position 3 of 5" or "Cancelled; {title} is back at position 2".
  - Step changes are announced at most once per step, as in OutputRow.
  - The ⋯ is "More options for {title}"; quick actions are "Pause {title}", "Resume {title}" and "Retry {title}".
