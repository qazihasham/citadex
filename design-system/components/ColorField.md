# ColorField

A labelled field for any colour, written as a hex value, with a swatch showing it. Used in Settings › Artifact themes for a theme's paper, ink and accent colours. A Project's colour uses ColorPicker instead, which offers only the Project hues.

- Provide `label` ("Background", "Ink", "Accent 1"…), `value` (`#RRGGBB`), `onChange(hex)`, and optionally `hint` and `error`.
- It looks and behaves like TextField: `field-h` tall, `bg-well`, `field-radius`, the label `field-label-gap` above. The swatch sits inside the field at the start, then the hex text in `field` style with `tabular-nums`.
- **Typing:** the user can type or paste `#RGB` or `#RRGGBB`, with or without `#`, in any case. On blur or Enter it is normalised to `#RRGGBB` in capitals and `onChange` fires. Something that isn't a colour shows the error "Enter a colour like #1F2430" and keeps the last valid value, so the theme never takes a broken colour.
- **Picking:** clicking the swatch opens the system colour chooser, seeded with the current value. Choosing a colour updates the field and calls `onChange`.
- The parent passes other errors in through `error`, such as a failed contrast check ("Ink needs more contrast with the background (3.1:1; at least 4.5:1)"). They show the same way as TextField errors.
- No Save step: like the rest of Settings, a valid change is saved as soon as it is made (BRAND › Using the components › Settings).

## Reference

- **Built on:** shadcn Input (`ui/input.tsx`) with TextField's field styles. The swatch is a `button` that clicks a visually hidden `<input type="color">`; there is no extra dependency.
- **Markup:** a visible `<label>` for the text input. The swatch button is labelled "Choose {label} colour", and its hidden colour input has `tabIndex={-1}` and `aria-hidden`. The input has `aria-invalid` and `aria-describedby` pointing at the hint or error.
- **Styles (tokens only):**
  - Field: TextField's (`field-h`, `field-x`, `field-radius`, `bg-well`, a 1px `line-strong` border, `field` text).
  - Swatch: `space-5` square, `radius-sm`, with a `hairline` `line-strong` outline so very light or very dark colours stay visible against `bg-well`. It sits `space-2` before the text. Its fill is the field's value, a data value set as the swatch's background, not a style literal.
- **States:** these follow TextField.
  - Focus shows a 1px `accent` border only.
  - An error turns the border `danger` and shows the icon and sentence.
  - Disabled uses `surface-3` and `ink-muted`. The swatch keeps its colour, and its button is disabled (no press, no hover).
  - On hover (inside `@media (hover:hover) and (pointer:fine)`) the swatch outline turns `ink-muted`.
- **Motion:** none. The swatch updates instantly.
- **Keyboard and ARIA:** Tab reaches the swatch button, then the text input. Enter or Space on the swatch opens the chooser. Enter in the text input commits the value. Error sentences are announced through `aria-describedby`, as in TextField.
