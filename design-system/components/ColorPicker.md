# ColorPicker

Chooses a Project's colour: a small circle shows the current Project hue, and clicking it opens a box of every Project hue to pick from. Used when creating or editing a Project, beside its name field.

- Provide `value` (a Project hue token name, such as `project-ocean`), `onChange` and `label` ("Project colour").
- Offers only the ten Project hues, never tool hues, `primary`, `accent` or status colours. `project-none` is not offered: a Project always has a hue.
- Each hue has a plain name used as its accessible label and tooltip: Ruby, Copper, Bronze, Moss, Pine, Ocean, Violet, Plum, Wine, Cocoa.
- Picking a hue closes the box, returns focus to the circle and updates the circle at once. There is no Save step.

## Reference

- **Built on:** shadcn Popover (`popover`, Radix Popover).
- **Markup:** the trigger is a `button` (`aria-haspopup="dialog"`, `aria-expanded`, `aria-label="Project colour: Ocean. Change"`) holding a 24px circle filled with the chosen hue, inside a `control-md` (40px) square hit area. The popover holds a `div role="radiogroup" aria-label="Project colour"` with ten `button role="radio" aria-checked` swatches in a 5 × 2 grid.
- **Styles (tokens only):**
  - Trigger: circle 24px, `radius-pill`, filled with the hue, 1px inner `line-strong` ring so dark hues stay visible on `surface-1`. Hit area `control-md`, `radius-pill`, no fill until hover.
  - Popover: `surface-3`, 1px `line-strong` border, `radius-lg`, `shadow-pop`, padding `space-3`. Grid gap `space-2`. Opens under the trigger, aligned to its start edge; flips when there is no room. It sits at `z-menu`, above the Dialog it is usually opened from.
  - Swatch: 32px circle (`radius-pill`) in the hue, inside a 40px hit area so touch targets stay large.
- **States:**
  - Hover (inside `@media (hover:hover) and (pointer:fine)`): trigger gets a `hover` wash; a swatch's hit area gets a `hover` wash.
  - Selected swatch: a white `check` Icon (16px, stroke 2, `on-saturated`) centred on it, plus a 2px `ink` ring 2px outside the circle, so selection reads by shape as well as colour.
  - Focus: the solid 2px `accent` ring 2px outside the trigger or swatch (no halo). Inside the box the focused swatch shows the ring; the selected one keeps its check.
  - Disabled trigger: circle at the hue, hit area `surface-3`, no press, not focusable for opening.
- **Motion:** the box fades and scales from 0.97 at its trigger edge, 150ms `cx-ease-out`; it closes with no animation. The trigger circle's colour swaps instantly. Press scale 0.97 on the trigger and swatches. Reduced motion: fade only.
- **Keyboard and ARIA:** Enter, Space or ↓ on the trigger opens the box with focus on the selected swatch. Arrow keys move through swatches in reading order (wrapping), Home and End go to the first and last, Enter or Space picks, Esc closes without change. Focus returns to the trigger on close. Each swatch has a Tooltip with its name.
