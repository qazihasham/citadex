# IconButton

A 40px circular button that holds only an icon.

- Provide `icon` and `label` (it becomes the accessible name and the tooltip). Optional `context`: the name of the thing the button acts on; the tooltip stays `label`, and the accessible name becomes "{label} for {context}".
- The ⋯ button (`icon: 'more'`) always has `label="More options"` and, in a list or card, `context={name}` (BRAND › Density). Optional `variant: 'round'` (44px, `surface-2`) for close buttons on sheets, and `pressed` for toggles.
- `size: 'xs'` uses `control-xs` (28px) with a 16px icon for dense rows and floating toolbars. It removes the base button's minimum height and padding. The default `size: 'md'` keeps the 40px button (44px for `variant: 'round'`).
- Use for secondary, well-known actions: more, close, collapse panel, copy, play.
- If the meaning is not universal, use a Button with a text label instead.

## Reference

- **Built on:** shadcn button (`app/src/renderer/src/components/ui/button.tsx`).
