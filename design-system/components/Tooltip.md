# Tooltip

A short label that appears above an icon-only control after a 400ms hover, or at once on keyboard focus.

- Wrap the trigger and provide `label`. Optional `delay`.
- Use to name icon-only buttons, and (through TruncatedText) to show the full text of a cut-off name.
- Also (owner, 2026-11-18): the reason a control is disabled (Button, IconButton, Select and StudioTile `disabledReason`) and a Studio tool's one-line description. These are read on hover and on keyboard focus and are linked with `aria-describedby`, so they are not hidden from anyone. Errors and warnings people must act on stay visible (Alert, field error).
- At most `tooltip-max-w` wide, wrapping onto more lines.
- **Motion:** the first Tooltip fades and scales from 0.97 in `dur-tooltip` `ease-out` after its delay. Once one is open, moving to a neighbour opens it at once with no animation (Radix `instant-open`: no transition). Reduced motion: fade only.

## Reference

- **Built on:** shadcn tooltip (`app/src/renderer/src/components/ui/tooltip.tsx`).
