# Checkbox

Turns one independent option on or off; a group of them picks several.

- **Built on:** `app/src/renderer/src/components/Checkbox.tsx` (Radix Checkbox).

- Provide the label as children, `checked`/`onChange` or `defaultChecked`, optional `icon`.
- A "Select all" row sits above the group and reflects whether every item is checked.
- The check mark draws in 220ms with ease-out; the box fills with `accent`.
- Stack several in `Citadex.CheckboxGroup`: 44px rows with no extra gap, the boxes aligned with the text above.
