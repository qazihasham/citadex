# Icon

The one icon set, lucide-react, behind a small `Icon` component so stroke and size stay consistent: 24px grid, 1.75px stroke, round caps and joins, drawn in `currentColor` (ADR 0006).

- Provide `name` (a Citadex name from the table below) and optionally `size` (16, 18, 20 default, 24). Screens use `Icon`, never a lucide import, so each meaning maps to one glyph app-wide.
- Decorative by default (`aria-hidden`). Pass `label` only when the icon stands alone and carries meaning (the "Public" globe).
- Colour comes from the parent's `color`: `ink-muted` for idle controls, `ink` when active, `on-saturated` inside an AppIcon (stroke 2 there).
- No emoji, no filled or duotone icons, no second icon set.
- New meaning: add a row to the table (Citadex name → lucide icon) in the same change that first uses it.

## Names

| Name | lucide icon |
| --- | --- |
| `add`, `plus` | `Plus` |
| `bold` | `Bold` (Note selection toolbar) |
| `italic` | `Italic` (Note selection toolbar) |
| `link` | `Link` (Note selection toolbar) |
| `heading` | `Heading` (Note selection toolbar) |
| `quote` | `Quote` (Note selection toolbar) |
| `alert-triangle` | `TriangleAlert` |
| `book` | `BookOpen` (a Project's Notebook count) |
| `note` | `NotebookPen` (a Source made from the person's own Note) |
| `notebook` | `NotebookText` (a Notebook's default AppIcon; empty Home) |
| `notebook-only` | `FileSymlink` (a Notebook-only Source, read from its own location) |
| `arrow-left` | `ArrowLeft` |
| `arrow-up` | `ArrowUp` (send a Chat message) |
| `check` | `Check` |
| `check-circle` | `CircleCheck` (a passed check) |
| `chevron-down` | `ChevronDown` |
| `chevron-left` | `ChevronLeft` (previous slide; M2) |
| `chevron-right` | `ChevronRight` |
| `chevron-up` | `ChevronUp` |
| `chevron-up` | `ChevronUp` |
| `close` | `X` |
| `doc` | `FileText` (PDF and DOCX Sources) |
| `edit` | `Pencil` (also a repaired unit) |
| `img` | `Image` |
| `loader` | `LoaderCircle` (Spinner only) |
| `more` | `Ellipsis` |
| `panel-left` | `PanelLeft` |
| `panel-right` | `PanelRight` |
| `pause` | `Pause` |
| `pending` | `CircleDashed` (a check not run yet) |
| `play` | `Play` |
| `retry` | `RefreshCw` |
| `upload` | `Upload` (Dropzone) |
| `search` | `Search` |
| `scissors` | `Scissors` (a cut unit) |
| `settings` | `Settings` |
| `slides` | `Presentation` (PPTX Sources) |
| `spreadsheet` | `FileSpreadsheet` (XLSX Sources) |
| `stop` | `Square` |
| `trash` | `Trash2` |
| `x-circle` | `CircleX` |
| `zoom-in` | `ZoomIn` |
| `zoom-out` | `ZoomOut` |
| `zoom-in` | `ZoomIn` |
| `zoom-out` | `ZoomOut` |
| `queue` | `ListOrdered` (App bar Queue button; M2) |
| `drag` | `GripVertical` (drag handle on a JobRow; M2) |
| `expand` | `Maximize2` (open the Queue manager from the Queue Sheet; M2) |
| `video` | `Clapperboard` (Video tool and video Artifacts; M2) |
| `palette` | `Palette` (Artifact themes; M2) |
| `download` | `Download` (model download, Export; M2) |
| `fullscreen` | `Expand` (VideoPlayer full screen; M2) |
| `fullscreen-exit` | `Shrink` (VideoPlayer, leave full screen; M2) |
| `skip-start` | `SkipBack` (players: back to start; M2) |
| `back-10` | `RotateCcw` (players: back 10 seconds; M2) |
| `forward-10` | `RotateCw` (players: forward 10 seconds; M2) |
| `volume` | `Volume2` (players: volume above half; M2) |
| `volume-low` | `Volume1` (players: volume at or below half; M2) |
| `volume-mute` | `VolumeX` (players: muted or volume 0; M2) |
| `transcript` | `ScrollText` (players: show or hide the transcript; M2) |

## Reference

- **Built on:** lucide-react (`app/src/renderer/src/components/Icon.tsx`).
- **Markup:** the lucide component with `size`, `strokeWidth={1.75}`, `absoluteStrokeWidth={false}` and `aria-hidden` (or `role="img"` + `aria-label` when `label` is given).
- **Styles:** none of its own; `color: currentColor`, `flex-shrink: 0`.
- **Motion:** none.
