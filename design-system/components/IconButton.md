# IconButton

A 40px circular button that holds only an icon.

- Provide `icon` and `label` (it becomes the accessible name and the tooltip). Optional `context`: the name of the thing the button acts on; the tooltip stays `label`, and the accessible name becomes "{label} for {context}".
- The ⋯ button (`icon: 'more'`) always has `label="More options"` and, in a list or card, `context={name}` (BRAND › Density). Optional `variant: 'round'` (44px, `surface-2`) for close buttons on sheets, and `pressed` for toggles.
- **Toggles** (owner, 2026-11-18): a toggle keeps one label ("Transcript", not "Show/Hide transcript") and sets `aria-pressed`. Pressed is a `surface-3` fill with an `ink` icon, so it reads without colour. A button that opens a panel or sheet (the Queue button) is not a toggle: it sets `aria-expanded` and `aria-controls`, and shows the same `surface-3` fill while its panel is open.
- `disabledReason` works as on Button. Disabled is an `ink-subtle` icon with no press; sizes come from `control-md`, `control-xs` and `touch-target`, never Tailwind size numbers or opacity steps.
- `size: 'xs'` uses `control-xs` (28px) with a 16px icon for dense rows and floating toolbars. It removes the base button's minimum height and padding. The default `size: 'md'` keeps the 40px button (44px for `variant: 'round'`).
- Use for secondary, well-known actions: more, close, collapse panel, copy, play.
- If the meaning is not universal, use a Button with a text label instead.

## Reference

- **Built on:** shadcn button (`app/src/renderer/src/components/ui/button.tsx`).
