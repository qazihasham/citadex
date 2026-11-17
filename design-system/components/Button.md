# Button

A pill-shaped command. `primary` is the single most important action on a screen; everything else is `tonal` or `ghost`.

- Provide a verb-first label ("Generate now", "New notebook"), `variant` (`primary`, `tonal` default, `ghost`, `danger`, `warning`), and optionally `size` (`sm`, `md`, `lg`), `icon`, `iconRight`, `loading`, `href`.
- ONE `primary` per screen or sheet. A Studio sheet footer is one "Generate now" (`primary`, `md`). Every Dialog footer button is `md`.
- `loading` swaps the icon for a spinner and keeps the width; say what is happening ("Generating"). When done, confirm briefly ("Added to Studio").
- `danger` is only for destructive, irreversible actions, and asks for confirmation first.
- `warning` is for a cautious, recoverable choice offered beside a `danger` one ("Keep Notebooks" next to "Delete Notebooks"): `warning-soft` fill, `warning` text, no hover fill (like `danger`). At most one per footer, and never without a `danger` sibling (owner, 2026-11-11).
- A Dialog footer keeps its buttons on one line; under `bp-compact` they stack full width.
- Presses scale to 0.97 on pointer-down; never remove that feedback.
- **Disabled with a reason** (owner, 2026-11-18): pass `disabledReason` (a short sentence: "Choose at least one Source", "Reading this deck") instead of explaining it in visible text near the button. The button stays focusable (`aria-disabled`, not the native `disabled`), ignores presses, shows the reason in a Tooltip on hover (400ms) and on keyboard focus, and links it with `aria-describedby`. When several reasons apply, show the first one the person must fix. A disabled button without a reason is only for the moment while something loads.
- Hover styles only inside the `fine-hover` variant (`(hover:hover) and (pointer:fine)`), never Tailwind's plain `hover:`.

## Reference

- **Built on:** shadcn button (`app/src/renderer/src/components/ui/button.tsx`).
