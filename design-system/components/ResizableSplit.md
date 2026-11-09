# ResizableSplit

Two sections stacked inside one Panel, with a handle between them that people drag to give one more room. On the Notebook screen the left Panel holds Sources above Chats.

- Provide `top`, `bottom`, `defaultSize` (the top's share, in percent; 55 by default), `minSize` per section (in percent; 20 by default) and `storageKey`. The chosen size is remembered under `storageKey` and restored next time.
- Each section scrolls on its own; its PanelSection title stays put at its top.
- Double-clicking the handle restores `defaultSize`.
- Below 900px, where Panels stack at full width, the split is dropped: the sections simply follow each other.

## Reference

- **Built on:** `app/src/renderer/src/components/ResizableSplit.tsx` using shadcn Resizable (`react-resizable-panels`, MIT), vertical direction.

- **Built on:** shadcn Resizable (`resizable`, react-resizable-panels, MIT), vertical direction.
- **Markup:** a vertical panel group holding two panels and one handle. The handle is a `div role="separator" aria-orientation="horizontal"` with `aria-valuenow`, `aria-valuemin`, `aria-valuemax` and `aria-label="Resize Sources and Chats"` (the label names the two sections).
- **Styles (tokens only):**
  - Handle: a `space-3` (12px) tall hit area across the full Panel width, with a 1px `line` hairline centred in it, running edge to edge like a PanelSection divider. A 32px × 4px grip in `line-strong`, `radius-pill`, sits centred on the line.
  - The sections keep the Panel's 16px inset; the handle's hit area is part of the 16px gap between groups, so the rhythm doesn't change.
- **States:**
  - Hover (inside `@media (hover:hover) and (pointer:fine)`): cursor `row-resize`; the grip turns `ink-muted`.
  - Dragging: the grip and hairline turn `accent`; text selection is suppressed while dragging.
  - Focus: the grip shows the solid 2px `accent` ring 2px outside it (no halo).
  - At a minimum: the handle still moves the other way; nothing collapses to zero.
- **Motion:** none. Resizing follows the pointer exactly; double-click restore is instant.
- **Keyboard and ARIA:** the handle is in the Tab order. ↑ and ↓ move it by 5%, Home and End jump to the minimum and maximum, Enter restores `defaultSize`. Screen readers hear the top section's share as the value.
