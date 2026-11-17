# PodcastPlayer

Plays a Deep Dive Audio: play and pause, skip, a seek bar, elapsed and total time, volume, speed and the transcript toggle, with keyboard shortcuts. It sits at the top of the podcast view, above the transcript. VideoPlayer reuses all of it.

- Provide `src` (a URL from the app's own protocol), `title`, and `onTime` (called with the current time, so the transcript can follow). Accept `seekTo` (`{ time, play }`) from outside: a TranscriptLine click moves playback to that time and starts playing. When `src` changes (VideoPlayer's 16:9 / 9:16 switch), the player keeps the current time and whether it was playing, restoring them once the new file's metadata loads.
- The screen owns one player; starting another preview or podcast pauses this one.
- Extra props: `transcriptShown` and `onTranscriptToggle(shown)`; the view owns the transcript and hides it when asked.
- **Control row, in order (owner, 2026-11-15):** back to start · back 10 s · play/pause · forward 10 s · seek bar · time · volume · speed · transcript toggle (VideoPlayer adds full screen at the end).
- Speed: pressing the speed Button opens a Menu below it with 0.25×, 0.5×, 0.75×, 1×, 1.25×, 1.5×, 1.75×, 2×, 2.5× and 3×; the current speed is checked, and picking one sets it and closes the Menu (owner, 2026-11-15).
- Volume: the volume IconButton mutes and unmutes; its icon shows the level (`volume`, `volume-low`, `volume-mute`). Next to it, a horizontal volume Slider (`player-volume-w` wide) shows while the pointer is over the volume group or the group has focus, and is hidden otherwise. Unmuting restores the volume from before muting; dragging the volume above 0 unmutes.
- Skip: back 10 s and forward 10 s stop at the start and the end; back to start goes to 0:00 and keeps playing or paused as it was.
- Transcript toggle: an IconButton (`transcript`) with the one label "Transcript" and `aria-pressed` while the transcript shows; pressed is the IconButton pressed look (`surface-3` fill).
- **Remembered** in Settings across podcasts, videos and restarts: speed, volume and whether the transcript shows. Mute is not remembered: every podcast or video opens unmuted.
- **Narrow (below `bp-panel-stack`):** back to start, speed and the transcript toggle move into a `more` Menu at the end of the row ("Back to start", "Speed · 1.5×" opening the speed list, "Hide transcript"); the volume Slider is not shown, only the mute IconButton. The row keeps back 10, play/pause, forward 10, seek, time, mute and ⋯ (and full screen in VideoPlayer).
- Hovering the seek bar shows the time under the pointer ("1:23") in a Tooltip-styled label above the track, following the pointer.
- In the podcast view the player stays fixed at the top; only the transcript below it scrolls.
- Time reads "3:12 / 15:04" (hours only when the episode reaches an hour).

## Reference

- **Built on:** `app/src/renderer/src/components/PodcastPlayer.tsx`; an HTML `audio` element; shadcn Slider (`slider`, Radix Slider) for the seek bar; the app's IconButton, Button and Spinner.
- **Markup:** `section aria-label="Podcast player: {title}"`. A row of: back to start and back 10 IconButtons, the play/pause IconButton (`play`/`pause`; label "Play {title}" / "Pause {title}"), the forward 10 IconButton, the seek Slider (`aria-label="Seek"`, `aria-valuetext="3 minutes 12 seconds of 15 minutes 4 seconds"`), the time text, the volume group (IconButton plus Slider), the speed Button and the transcript IconButton.
- **Styles (tokens only):**
  - Container: `surface-1`, 1px `line` border, `radius-2xl`, padding `space-4` `space-5`; the row's gap is `space-3`, items centred.
  - Play/pause: an IconButton at `control-lg` (48px) with `surface-2` fill so it's the clear main control; not `primary` (the screen's primary action belongs elsewhere). Back to start, back 10, forward 10, volume and transcript: ghost IconButtons at `control-sm`.
  - Volume Slider: styled as the seek bar (track, played part `accent`, thumb) at `player-volume-w` wide; it appears and hides without animation (used often).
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
- **Keyboard shortcuts (owner, 2026-11-15).** They work anywhere in the podcast or video view, not only inside the player, except while focus is in a text field, text area or contenteditable (the Composer, a Note), or a Menu or Dialog is open. Keys pressed with Ctrl, Alt or Meta are left to the app.

  | Key | Action |
  | --- | --- |
  | Space or K | Play or pause |
  | ← / → or J / L | Back / forward 10 s |
  | ↑ / ↓ | Volume up / down 5% (unmutes) |
  | M | Mute or unmute |
  | Home or 0 | Back to start |
  | End | Go to the end |
  | Shift+. / Shift+, | Next / previous speed in the list |
  | T | Show or hide the transcript |
  | 1–9 | Jump to 10–90% |

  On a focused control its own keys win: Space or Enter presses a focused button, and the arrows move a focused Slider (10 s on the seek bar, 5% on the volume; PageUp and PageDown 30 s on the seek bar). Each IconButton's Tooltip names its shortcut with a Kbd ("Back 10 seconds" `←`), and the control carries `aria-keyshortcuts`. A shortcut never moves focus. A volume or speed change from the keyboard shows a brief Tooltip-styled readout ("Volume 65%", "1.5×") above that control, `aria-live="polite"`, gone after `dur-controls-idle`.
- **ARIA:** labels "Back to start", "Back 10 seconds", "Forward 10 seconds", "Mute" / "Unmute"; the volume Slider has `aria-label="Volume"` and `aria-valuetext="65%"`. The time is not a live region (it would chatter); the seek Slider's `aria-valuetext` carries it.
