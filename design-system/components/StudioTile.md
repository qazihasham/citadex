# StudioTile

A button that opens a Studio tool: the tool's AppIcon, its name, and an optional New badge. Its short description is a Tooltip, not visible text (owner, 2026-11-18).

- Provide `label`, `description`, `icon`, `color` (one of the nine tool hues), `onClick`, and optional `badge` and `disabledReason`. `description` ("A slide deck from your Sources.") shows as the tile's Tooltip after 400ms hover or on focus, and is its `aria-describedby`. A disabled tile has no press action and its Tooltip shows `disabledReason` instead.
- Lay tiles in `Citadex.StudioGrid`: `tile-min` (152px) minimum columns, 8px apart — two columns in a 360px side panel, one on a narrow phone.

## Reference

- **Built on:** [StudioTile.tsx](../../app/src/renderer/src/components/StudioTile.tsx); AppIcon, Badge and Tooltip from the app's components.
- **Markup:** a real button, `min-height: control-lg` (48px), with a 28px AppIcon in the tool's hue, the one-line name (`label`, ellipsis), plus an optional New badge. It uses Button's `disabledReason` mechanism; no wrapper of its own.
- **States:** hover steps up to `surface-3`; focus is a solid 2px `accent` outline offset by 2px; disabled tiles have no press effect.
- **Motion:** press scales to .97 in 160ms with the ease-out curve; reduced motion removes the scale.
- **Keyboard and ARIA:** native button activation; disabled tiles stay focusable (`aria-disabled`) so their reason can be read, and do nothing when activated.
