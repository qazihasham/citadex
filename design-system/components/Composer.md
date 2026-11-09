# Composer

- **Built on:** `app/src/renderer/src/components/Composer.tsx` using Citadex Button and IconButton.

The floating pill where people ask questions of their sources.

- Provide `placeholder`, `meta` (the number of sources in use) and `onSend`. Pass `onSettings={false}` to hide the settings button.
- Enter sends; the Send button stays disabled (and grey) until there is text, then turns `primary`.
- When the composer is narrower than 480px the source count hides so the prompt keeps its room.
- Keep it pinned below the conversation with the disclaimer line under it in `caption`.
