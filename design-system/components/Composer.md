# Composer

- **Built on:** `app/src/renderer/src/components/Composer.tsx` using Citadex Button and IconButton.

The floating pill where people ask questions of their sources.

- Provide `placeholder`, `meta` (the number of sources in use) and `onSend`. Pass `onSettings={false}` to hide the settings button.
- Enter sends; the Send button stays disabled (and grey) until there is text, then turns `primary`.
- When the composer is narrower than 480px the source count hides so the prompt keeps its room.
- Keep it pinned below the conversation with the disclaimer line under it in `caption`.
- **Size:** on desktop the pill is `control-lg` (48px) tall with one line of text: prompt text `body` (15px, line-height 1.5), padding `space-1` `space-1` `space-1` `space-4`, the Send IconButton 36px (`control-sm`) sitting in the right end. The source count is `caption` in `ink-subtle`. The text area grows to six lines, then scrolls. Below 600px the prompt text is 16px so phones don't zoom.
- **Disclaimer:** `caption` (12px, 500) in `ink-subtle`, centred under the pill, `space-2` (8px) below it; one line, truncating if needed.
