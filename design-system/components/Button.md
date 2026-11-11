# Button

A pill-shaped command. `primary` is the single most important action on a screen; everything else is `tonal` or `ghost`.

- Provide a verb-first label ("Generate now", "New notebook"), `variant` (`primary`, `tonal` default, `ghost`, `danger`, `warning`), and optionally `size` (`sm`, `md`, `lg`), `icon`, `iconRight`, `loading`, `href`.
- ONE `primary` per screen or sheet. A Studio sheet footer is one "Generate now" (`primary`, `md`). Every Dialog footer button is `md`.
- `loading` swaps the icon for a spinner and keeps the width; say what is happening ("Generating"). When done, confirm briefly ("Added to Studio").
- `danger` is only for destructive, irreversible actions, and asks for confirmation first.
- `warning` is for a cautious, recoverable choice offered beside a `danger` one ("Keep Notebooks" next to "Delete Notebooks"): `warning-soft` fill, `warning` text, no hover fill (like `danger`). At most one per footer, and never without a `danger` sibling (owner, 2026-11-11).
- A Dialog footer keeps its buttons on one line; under `bp-compact` they stack full width.
- Presses scale to 0.97 on pointer-down; never remove that feedback.

## Reference

- **Built on:** shadcn button (`app/src/renderer/src/components/ui/button.tsx`).
