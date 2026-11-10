# Dialog

A Sheet shown over a dimmed, blurred page, for a task that must finish or be cancelled before going back.

- Provide `open`, `onClose`, `size` (`sm`, `md` default, `lg`), plus every Sheet prop. Widths come from `dialog-w-sm` (26rem: confirmations, renames, "New project", "New notebook"), `dialog-w-md` (36rem: forms and Studio sheets) and `dialog-w-lg` (`measure`: lists and long content such as Search your Library, Bibliographic details, Possible duplicate). No Dialog sets its own width.
- Enters by scaling up from 96.5% with a slight blur that clears (300ms); leaves faster (170ms). Centred on larger screens; under 600px it rises from the bottom edge as a full-width sheet.
- Closes on the scrim, the close button or Escape, and moves focus into the sheet when it opens.
- Mark a preferred initial focus target with `data-autofocus`; Dialog focuses it when opening.

## Reference

- **Built on:** shadcn dialog (`app/src/renderer/src/components/ui/dialog.tsx`).
