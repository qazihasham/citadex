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
| `alert-triangle` | `TriangleAlert` |
| `arrow-left` | `ArrowLeft` |
| `check` | `Check` |
| `chevron-down` | `ChevronDown` |
| `chevron-right` | `ChevronRight` |
| `close` | `X` |
| `edit` | `Pencil` |
| `img` | `Image` |
| `loader` | `LoaderCircle` (Spinner only) |
| `more` | `Ellipsis` |
| `panel-left` | `PanelLeft` |
| `panel-right` | `PanelRight` |
| `pause` | `Pause` |
| `play` | `Play` |
| `settings` | `Settings` |
| `stop` | `Square` |
| `trash` | `Trash2` |
| `x-circle` | `CircleX` |

## Reference

- **Built on:** lucide-react (`app/src/renderer/src/components/Icon.tsx`).
- **Markup:** the lucide component with `size`, `strokeWidth={1.75}`, `absoluteStrokeWidth={false}` and `aria-hidden` (or `role="img"` + `aria-label` when `label` is given).
- **Styles:** none of its own; `color: currentColor`, `flex-shrink: 0`.
- **Motion:** none.
