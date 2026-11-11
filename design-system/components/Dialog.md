# Dialog

A Sheet shown over a dimmed, blurred page, for a task that must finish or be cancelled before going back.

- Provide `open`, `onClose`, `size` (`sm`, `md` default, `lg`), plus every Sheet prop. Widths come from `dialog-w-sm` (26rem: confirmations, renames, "New project", "New notebook"), `dialog-w-md` (32rem: forms) and `dialog-w-lg` (40rem: lists, long content and Studio sheets such as Search your Library, Bibliographic details, Possible duplicate, Deep Dive Audio). No Dialog sets its own width.
- Height: at most the window height minus twice `dialog-edge` (40px gap above and below when centred). Longer content scrolls in the body; the header and footer stay put.
- The title is one line: a string title renders through TruncatedText, so a long name ends in "…" with a Tooltip.
- With no `data-autofocus` target (and not an alert), opening focuses the dialog itself, not its close button, so the close button's Tooltip doesn't pop up on open.
- Enters by scaling up from 96.5% with a slight blur that clears (300ms); leaves faster (170ms). Centred on larger screens; under 600px it rises from the bottom edge as a full-width sheet.
- Closes on the scrim, the close button or Escape, and moves focus into the sheet when it opens.
- Mark a preferred initial focus target with `data-autofocus`; Dialog focuses it when opening.

## Reference

- **Built on:** shadcn dialog (`app/src/renderer/src/components/ui/dialog.tsx`).
