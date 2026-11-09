# Dropzone

A large dashed target for dropping or browsing files.

- Provide `onFiles(files)`, optional `title`, `hint` (supported types) and `accept`.
- On drag-over the border turns `accent`, the field tints and the copy changes to "Drop to add these files".
- Show the added files as chips below it, and the remaining limit with a Progress bar.

- **Built on:** a keyboard-operable target, native file input, shared `Icon`, `Badge` and `Progress` (`app/src/renderer/src/components/Dropzone.tsx`).
