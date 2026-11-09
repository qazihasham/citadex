# StudioTile

A button that opens a Studio tool: the tool's AppIcon, its name, a short description, and an optional New badge.

- Provide `label`, `description`, `icon`, `color` (one of the nine tool hues), `onClick`, and optional `badge` and `disabledReason`. A disabled tile has no press action and exposes its reason to assistive technology and on focus or hover.
- Lay tiles in `Citadex.StudioGrid`: `tile-min` (152px) minimum columns, 8px apart — two columns in a 360px side panel, one on a narrow phone.

## Reference

- **Built on:** [StudioTile.tsx](../../app/src/renderer/src/components/StudioTile.tsx); AppIcon, Badge and Tooltip from the app's components.
- **Markup:** a real button with a 28px AppIcon in the tool's hue, a two-line name and short description, plus an optional New badge. Disabled tiles use the disabled button state, with their reason in an accessible description and a Tooltip.
- **States:** hover steps up to `surface-3`; focus is a solid 2px `accent` outline offset by 2px; disabled tiles have no press effect.
- **Motion:** press scales to .97 in 160ms with the ease-out curve; reduced motion removes the scale.
- **Keyboard and ARIA:** native button activation; disabled tiles are skipped by tab navigation and their reason is available to assistive technology.
