# PodcastPlayer

Plays a Deep Dive Audio: play and pause, a seek bar, elapsed and total time, and speed. It sits at the top of the podcast view, above the transcript.

- Provide `src` (a URL from the app's own protocol), `title`, and `onTime` (called with the current time, so the transcript can follow). Accept `seekTo` (seconds) from outside so a TranscriptLine click can move playback.
- The screen owns one player; starting another preview or podcast pauses this one.
- Speed cycles through 1×, 1.25×, 1.5×, 2×, 0.75× on each press, and is remembered for the next podcast.
- Time reads "3:12 / 15:04" (hours only when the episode reaches an hour).

## Reference

- **Built on:** `app/src/renderer/src/components/PodcastPlayer.tsx`; an HTML `audio` element; shadcn Slider (`slider`, Radix Slider) for the seek bar; the app's IconButton, Button and Spinner.
- **Markup:** `section aria-label="Podcast player: {title}"`. A row of: play/pause IconButton (`play`/`pause`; label "Play {title}" / "Pause {title}"), the seek Slider (`aria-label="Seek"`, `aria-valuetext="3 minutes 12 seconds of 15 minutes 4 seconds"`), the time text, and the speed Button.
- **Styles (tokens only):**
  - Container: `surface-1`, 1px `line` border, `radius-2xl`, padding `space-4` `space-5`; the row's gap is `space-3`, items centred.
  - Play/pause: an IconButton at `control-lg` (48px) with `surface-2` fill so it's the clear first control; not `primary` (the screen's primary action belongs elsewhere).
  - Seek: track 4px, `radius-pill`, `surface-4`; played part `accent`; thumb 16px circle in `ink`, with the hit area grown to 44px tall. It takes the free width.
  - Time: `meta` size, `ink-muted`, tabular numerals, no wrap.
  - Speed: a ghost Button at `control-sm`, `label` size, tabular numerals, `aria-label="Playback speed {n}×. Change speed"`.
  - Under 480px the time drops to a second line under the seek bar, aligned to its end.
- **States:**
  - Hover (inside `@media (hover:hover) and (pointer:fine)`): the thumb grows to 20px; IconButton and Button hovers as their specs.
  - Focus: the solid 2px `accent` ring on each control; on the Slider it rings the thumb.
  - Loading (audio not ready): the play button shows a Spinner and is disabled; the seek bar is disabled.
  - Error (audio element fires `error`): stop the Spinner, disable play and seek, and show "Can't play this audio." below the controls in `caption` size and `ink-muted`.
  - Ended: the button returns to `play`; pressing it starts from the beginning.
- **Motion:** the play/pause glyph swaps instantly; press scale 0.97. The played part follows `timeupdate` with no easing. Nothing else moves.
- **Keyboard and ARIA:** Space or Enter on the button plays or pauses. On the seek bar, ← and → move 5 seconds, PageUp and PageDown 30 seconds, Home and End to the start and end. The time is not a live region (it would chatter); the Slider's `aria-valuetext` carries it.
