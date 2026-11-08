# Icon

The line-icon set: 24px grid, 1.7px stroke (1.9 at 16px), round caps and joins, drawn in `currentColor`.

- Provide `name` (see `Citadex.Icon.names`) and optionally `size` (16, 18, 20 default, 24).
- Decorative by default (`aria-hidden`). Pass `label` only when the icon stands alone and carries meaning (the "Public" globe).
- Colour comes from the parent's `color`: `ink-muted` for idle controls, `ink` when active, `on-saturated` inside an AppIcon.
- Do not mix in emoji or filled glyph sets. Do not use an icon without a visible label or an `aria-label` on its button.
- App additions beyond the reference set: `stop` (a 10×10 square, 2px corner radius, centred), for stopping Voice previews (VoiceRow, HostRow).
