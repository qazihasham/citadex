# Switch

Turns a setting on or off immediately, like a light switch.

- Provide `label`, optional `description`, and `checked`/`onChange` or `defaultChecked`. Without a `label`, pass `ariaLabel`.
- The knob slides on the iOS drawer curve (280ms) and the track fills with `primary`.
- Use only for changes that take effect at once. Choices that are submitted later use a Checkbox.
