# OptionCards

Large selectable cards for choosing one format, each with a title and a one-sentence description.

- Provide `label`, `options` (`{value, title, description?, badge?, icon?}`), `value`/`onChange` or `defaultValue`, optional `minWidth` and `variant: 'compact'`.
- Default: two to four cards in a row (Deep Dive, Brief, Critique, Debate). The selected card fills with `selected`, takes a `selected-line` border and a filled check.
- `compact`: one-line choices with a leading icon and a trailing tick ("What should the video focus on?").
- Describe the outcome, not the mechanism.
