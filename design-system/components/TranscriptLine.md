# TranscriptLine

One line of a podcast transcript: the Host who says it, what they say, and CitationChips after its factual units. The line being played is marked, and clicking a line plays from there.

- Provide `host` (the Host's Voice name, such as "Maya"), `units` (`{ text, citations }`, as in ChatMessage), `start` (seconds), `active` and `onSeek`.
- Clicking anywhere on the line's text also plays from the line's start (owner, 2026-11-11), except when the click ends a text selection (so text can be selected and copied) or lands on a CitationChip (which opens its citation). The time button stays the keyboard and screen-reader target; the text area adds no extra tab stop.
- Lines from the same Host in a row still each show the name: transcripts are read in pieces.
- The screen keeps the active line in view while playing, unless the person has scrolled in the last 4 seconds, and never moves focus.

## Reference

- **Built on:** `app/src/renderer/src/components/TranscriptLine.tsx`; CitationChip from the app's components.
- **Markup:** an `li` in the transcript's `ol`. It holds a `button` (the seek target, `aria-label="Play from {m:ss}, {host}"`) wrapping the Host name and start time, and a `p` of the units with their chips after it. Chips stay outside the seek button so each is its own control. The `p` takes a pointer click handler (no role, no tabindex): it ignores clicks whose target is inside a button or link, and clicks made while `window.getSelection()` holds a non-empty selection inside the line. Hover (fine pointers only): the line gets the `hover` fill, the text keeps the text cursor.
- **Styles (tokens only):**
  - Line: a grid of a 96px name column and the text; gap `space-4`; padding `space-3` `space-4`; `radius-lg`. Under 480px the name sits above the text.
  - Name: `label` size, 600, `ink`; start time under it in `caption`, `ink-subtle`, tabular numerals.
  - Text: `body` size (0.9375rem, 1.5) in `ink`, kept under `measure`.
  - Lines sit flush; their padding sets the rhythm.
- **States:**
  - Active: `passage` background with a 2px `accent` bar on the left edge, so it reads without colour. Only one line is active.
  - Hover (inside `@media (hover:hover) and (pointer:fine)`): `hover` wash, and a `play` Icon (16px, `ink-muted`) appears beside the time.
  - Focus: the solid 2px `accent` ring around the seek button.
- **Motion:** the active mark moves to the next line instantly (it changes every few seconds; animating it would distract). Keeping the line in view scrolls smoothly unless reduced motion is on.
- **Keyboard and ARIA:** Tab moves through each line's seek button and then its chips. Enter or Space plays from the line. The active line's `li` has `aria-current="true"`.

## Chapter heading (video transcript)

A video's transcript is split into chapters, one per slide (BRAND.md › Using the components, video view). Build it once as `TranscriptChapter` (`title`) beside TranscriptLine, and use it only between transcript lines.

- **Markup:** an `li` with no list marker in the transcript's `ol`, holding an `h3` with the chapter title (the slide's chapter title). It is not a control: it does not seek, and the lines under it keep their own seek buttons.
- **Styles (tokens only):** `label` size, 600, `ink`, one line with an ellipsis; padding `space-4` above and `space-4` on the sides (lined up with the lines' text inset), none below; no rule or background.
- **States and motion:** none. It is never marked active.
- **Keyboard and ARIA:** not focusable; screen readers reach it as a level-3 heading, so headings navigation jumps chapter to chapter.
