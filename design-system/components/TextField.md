# TextField

A labelled single- or multi-line text input in a recessed `bg-well`.

- Provide `label`, `placeholder`, and optionally `hint`, `error`, `multiline`, `kbd` + `onAcceptSuggestion` (Tab fills the placeholder as a suggested prompt).
- Labels sit above the field in `body` weight 500. Put help in `hint`, not in the placeholder.
- Validate on blur or submit, never while typing. `error` turns the border `danger` and adds an icon and a sentence that says how to fix it.
- Focus shows the `accent` border with a 3px `focus-halo`.
