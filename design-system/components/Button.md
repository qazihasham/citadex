# Button

A pill-shaped command. `primary` is the single most important action on a screen; everything else is `tonal` or `ghost`.

- Provide a verb-first label ("Generate now", "New notebook"), `variant` (`primary`, `tonal` default, `ghost`, `danger`), and optionally `size` (`sm`, `md`, `lg`), `icon`, `iconRight`, `loading`, `href`.
- ONE `primary` per screen or sheet. A sheet footer is "Generate later" (`ghost`) then "Generate now" (`primary`, `lg`).
- `loading` swaps the icon for a spinner and keeps the width; say what is happening ("Generating"). When done, confirm briefly ("Added to Studio").
- `danger` is only for destructive, irreversible actions, and asks for confirmation first.
- Presses scale to 0.97 on pointer-down; never remove that feedback.

## Reference

- **Built on:** shadcn button (`app/src/renderer/src/components/ui/button.tsx`).
