# OptionCards

Large selectable cards for choosing one format, each with a title and a one-sentence description.

- Provide `label`, `options` (`{value, title, description?, badge?, icon?}`), `value`/`onChange` or `defaultValue`, optional `minWidth` and `variant: 'compact'`.
- Default: two to four cards in a row (Deep Dive, Brief, Critique, Debate). The selected card fills with `selected`, takes a `selected-line` border and a filled check.
- `compact`: one-line choices with a leading icon and a trailing tick ("What should the video focus on?").
- Describe the outcome, not the mechanism.

## Reference

- **Built on:** [OptionCards.tsx](../../app/src/renderer/src/components/OptionCards.tsx); Badge and Icon from the app's components.
- **Markup:** a labelled `radiogroup` containing one real button with `role="radio"` per option. The selected card has a `selected` fill, `selected-line` border and filled check. Compact choices use a leading icon and trailing check.
- **States:** unselected cards have a `line-strong` border; selected cards use `selected` and `selected-line`; hover uses the hover wash; focus is a solid 2px `accent` outline offset by 2px.
- **Motion:** selection changes immediately; press scales to .97 in 160ms with the ease-out curve; reduced motion removes the scale.
- **Keyboard and ARIA:** exactly one selected radio is in the tab order. Arrow keys move focus and selection through the options, wrapping at each end. `aria-checked` reflects the selected value.
