# OutputRow

Something Studio made, or is making: tool icon, title, meta, and actions.

- Provide `title`, `meta` ("8:22 · Explainer · 1 source · 2d ago"), `icon`, `color` (the hue of the tool that made it), `playable`, `onPlay`, `onMenu`, and `pending` while it generates.
- Pending rows show a spinner in the tile, "Generating · usually a few minutes", and a soft highlight that sweeps across the whole row (1.6s, linear, stops under reduced motion). The row is `aria-busy` until it is ready.
- New rows slide in at the top of the list (420ms, ease-out).
