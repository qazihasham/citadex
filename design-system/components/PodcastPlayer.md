# PodcastPlayer

Plays a Deep Dive Audio: play and pause, a seek bar, elapsed and total time, and speed. It sits at the top of the podcast view, above the transcript.

- Provide `src` (a URL from the app's own protocol), `title`, and `onTime` (called with the current time, so the transcript can follow). Accept `seekTo` (`{ time, play }`) from outside: a TranscriptLine click moves playback to that time and starts playing.
- The screen owns one player; starting another preview or podcast pauses this one.
- Speed: pressing the speed Button opens a Menu below it with 0.5×, 0.75×, 1×, 1.25×, 1.5×, 1.75×, 2× and 3×; the current speed is checked, and picking one sets it and closes the Menu (owner, 2026-11-11). The speed is remembered for the next podcast.
- Hovering the seek bar shows the time under the pointer ("1:23") in a Tooltip-styled label above the track, following the pointer.
- In the podcast view the player stays fixed at the top; only the transcript below it scrolls.
- Time reads "3:12 / 15:04" (hours only when the episode reaches an hour).

## Reference

- **Built on:** `app/src/renderer/src/components/PodcastPlayer.tsx`; an HTML `audio` element; shadcn Slider (`slider`, Radix Slider) for the seek bar; the app's IconButton, Button and Spinner.
- **Markup:** `section aria-label="Podcast player: {title}"`. A row of: play/pause IconButton (`play`/`pause`; label "Play {title}" / "Pause {title}"), the seek Slider (`aria-label="Seek"`, `aria-valuetext="3 minutes 12 seconds of 15 minutes 4 seconds"`), the time text, and the speed Button.
- **Styles (tokens only):**
  - Container: `surface-1`, 1px `line` border, `radius-2xl`, padding `space-4` `space-5`; the row's gap is `space-3`, items centred.
  - Play/pause: an IconButton at `control-lg` (48px) with `surface-2` fill so it's the clear first control; not `primary` (the screen's primary action belongs elsewhere).
  - Seek: track 4px, `radius-pill`, `surface-4`; played part `accent`; thumb 16px circle in `ink`, with the hit area grown to 44px tall. It takes the free width.
  - Time: `meta` size, `ink-muted`, tabular numerals, no wrap.
  - Speed: a ghost Button at `control-sm`, `label` size, tabular numerals, `aria-label="Playback speed {n}×. Change speed"`, `aria-haspopup="menu"`. It is the trigger of a Menu (`align: 'end'`, the shared list style) whose rows are single-choice (`menuitemradio`), labelled "0.5×" … "3×".
  - Hover time: the Tooltip surface and text style (same tokens as Tooltip), tabular numerals, centred on the pointer's x and clamped inside the track, sitting above the track. Only inside `@media (hover:hover) and (pointer:fine)`; hidden while not hovering. It is `aria-hidden` (the Slider's `aria-valuetext` already names the time).
  - Under 480px the time drops to a second line under the seek bar, aligned to its end.
- **States:**
  - Hover (inside `@media (hover:hover) and (pointer:fine)`): the thumb grows to 20px and the hover time shows; IconButton and Button hovers as their specs.
  - Focus: the solid 2px `accent` ring on each control; on the Slider it rings the thumb.
  - Loading (audio not ready): the play button shows a Spinner and is disabled; the seek bar is disabled.
  - Error (audio element fires `error`): stop the Spinner, disable play and seek, and show "Can't play this audio." below the controls in `caption` size and `ink-muted`.
  - Ended: the button returns to `play`; pressing it starts from the beginning.
- **Motion:** the play/pause glyph swaps instantly; press scale 0.97. The played part follows `timeupdate` with no easing. Nothing else moves.
- **Keyboard and ARIA:** Space or Enter on the button plays or pauses. On the seek bar, ← and → move 5 seconds, PageUp and PageDown 30 seconds, Home and End to the start and end. The time is not a live region (it would chatter); the Slider's `aria-valuetext` carries it.
