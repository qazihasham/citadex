# Dialog

A Sheet shown over a dimmed, blurred page, for a task that must finish or be cancelled before going back.

- Provide `open`, `onClose`, `width`, plus every Sheet prop.
- Enters by scaling up from 96.5% with a slight blur that clears (300ms); leaves faster (170ms). Centred on larger screens; under 600px it rises from the bottom edge as a full-width sheet.
- Closes on the scrim, the close button or Escape, and moves focus into the sheet when it opens.
- Mark a preferred initial focus target with `data-autofocus`; Dialog focuses it when opening.

## Reference

- **Built on:** shadcn dialog (`app/src/renderer/src/components/ui/dialog.tsx`).
