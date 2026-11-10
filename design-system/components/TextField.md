# TextField

A labelled single- or multi-line text input in a recessed `bg-well`.

- Provide `label`, `placeholder`, and optionally `hint`, `error`, `multiline`, `kbd` + `onAcceptSuggestion` (Tab fills the placeholder as a suggested prompt).
- The field is `field-h` (40px) tall with `field-x` side padding, `field-radius`, and its text in the `field` style (14px). The label sits `field-label-gap` above it in `field-label` (14px, 500). Multiline fields start at three lines of `field` text. Put help in `hint`, not in the placeholder.
- Validate on blur or submit, never while typing. `error` turns the border `danger` and adds an icon and a sentence that says how to fix it.
- Focus shows only a 1px `accent` border: no outer ring, no halo (owner, 2026-11-11; BRAND › Calm focus).
- **Soft limit:** pass `recommendedLength` to show a live counter ("142 / 300") at the end of the hint row. Past the recommendation the counter switches to `warning` with the warning icon and the words "Longer than recommended". It never blocks typing, never turns the border `danger`, and never counts as an error. Use it where shorter is better but longer is allowed (Role instructions).

## Reference: soft limit

- **Built on:** shadcn Input and Textarea (`app/src/renderer/src/components/ui/input.tsx`, `app/src/renderer/src/components/ui/textarea.tsx`).

- Markup: under the input, a `div.cx-field__meta` row holding the optional `p.cx-hint` (left) and `span.cx-count` (right). The input gets `aria-describedby` pointing at the hint and the counter.
- Styles (tokens only): `.cx-field__meta{display:flex;align-items:baseline;gap:var(--space-2)}`; `.cx-count{margin-left:auto;font-size:.8125rem;line-height:1.45;color:var(--ink-subtle);font-variant-numeric:tabular-nums;white-space:nowrap}`; `.cx-count.is-over{display:inline-flex;align-items:center;gap:var(--space-1);color:var(--warning)}` with a 16px `alert-triangle` Icon before the text.
- States: under or at the recommendation, "n / max" in `ink-subtle`; over, icon + "n / max · Longer than recommended" in `warning`. No motion beyond the colour change (180ms ease, none under reduced motion).
- Screen readers: the counter is in a polite live region that announces only when the count crosses the recommendation in either direction, not on every keystroke.
