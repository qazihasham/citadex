# Switch

Turns a setting on or off immediately, like a light switch.

- Provide `label`, optional `description`, and `checked`/`onChange` or `defaultChecked`. Without a `label`, pass `ariaLabel`.
- The knob slides on the iOS drawer curve (280ms) and the track fills with `primary`.
- Use only for changes that take effect at once. Choices that are submitted later use a Checkbox.

## Reference (app)

- **Built on:** shadcn Switch (`radix-ui`), in `app/src/renderer/src/components/Switch.tsx` and `ui/switch.tsx`.
- **Motion:** the track colour and the thumb movement both use `--dur-hover-slow` (220ms). The thumb eases with `--ease-out`. The reference's separate 280ms drawer curve isn't used, and there's no extra token for it (decided 2026-11-10).
- **Disabled:** shown by colour, like other disabled controls: a `surface-3` track and an `ink-subtle` thumb, with a `not-allowed` cursor. There's no opacity token.
- **Size:** use token classes, never inline styles.
