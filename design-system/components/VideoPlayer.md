# VideoPlayer

Plays a video Artifact in the video view: the picture, then the same controls as PodcastPlayer, plus chapters and full screen. It sits at the top of the video view, above the transcript (`docs/GLOSSARY.md` › Presenter, Artifact).

- Everything in `PodcastPlayer.md` applies (props `src`, `title`, `onTime`, `seekTo`; one player per screen; the speed Menu from 0.5× to 3×, remembered; hover time on the seek bar; the time readout; loading, error and ended states). Differences are below.
- Extra props: `chapters` (`{ time, title }[]`, one per slide), `format` (`landscape` or `portrait`), and `onChapter(index)` (called when playback enters a chapter, so the view can mark it).
- **Picture:** the video sits above the controls inside the player. Its box is always 16:9 at the player's width, no taller than `video-max-h` (it narrows to stay 16:9); a portrait video is centred in that box with `video-well` bars on both sides, so switching format never moves the controls or the transcript.
- **Clicking the picture** plays or pauses. A double click toggles full screen.
- **Chapters:** each chapter start is a `chapter-gap` cut in the seek track. The hover label shows the chapter title with the time: "Methods · 1:23". A chapter list is not part of the player; the transcript shows chapter headings.
- **Full screen:** a `fullscreen` IconButton after the speed Button ("Full screen" / "Exit full screen"). In full screen the controls sit over the bottom of the picture on a `scrim`, and hide after `dur-controls-idle` without pointer movement while playing; any key or pointer movement brings them back.
- **No overlay play button** on the picture and no thumbnails on the seek bar; the picture stays clean, like the videos themselves.

## Reference

- **Built on:** the app's PodcastPlayer (shared controls); an HTML `video` element with the app's media protocol; Radix Slider for the seek bar; IconButton, Button, Menu, Spinner; the Fullscreen API on the player's `section`.
- **Markup:** `section aria-label="Video player: {title}"`. The `video` element has no native controls and is `aria-hidden` (the controls below carry the meaning); a visually hidden heading names the current chapter. Control row exactly as PodcastPlayer, then the `fullscreen` IconButton.
- **Styles (tokens only):**
  - Container: as PodcastPlayer (`surface-1`, `line` border, `radius-2xl`, padding `space-4 space-5`), with the picture first and `space-4` between picture and controls.
  - Picture box: `video-well` fill, `radius-lg` (outer `radius-2xl` minus the inset), clipped; `aspect-ratio` 16 / 9 (a data value from the format, not a style literal); the `video` inside uses `object-fit: contain`.
  - Chapter gaps: the track is drawn in segments with `chapter-gap` between them, in the container's `surface-1`, so the cut reads on both the played (`accent`) and unplayed (`surface-4`) parts.
  - Full screen: the section fills the screen on `video-well`; the picture fills it with `object-fit: contain`; the control row sits at the bottom with `space-5` insets on a `scrim` band, text and icons `ink`.
- **States:** as PodcastPlayer. Loading: a Spinner centred in the picture box as well as on the play button. Error: the picture box shows "Can't play this video." in `caption` `ink-muted`, centred.
- **Motion:** the play/pause glyph swaps instantly; press scale 0.97 on controls (not on the picture). Full-screen controls fade out over `dur-fade-slow` with `ease-standard` and back in over `dur-fade`; entering and leaving full screen is the system's own transition. Reduced motion: the controls never auto-hide.
- **Keyboard and ARIA:** PodcastPlayer's keys, plus, with focus anywhere in the player: Space or K plays or pauses; F toggles full screen; ← and → move 5 s; J and L move 10 s; Shift+N / Shift+P go to the next / previous chapter. Esc leaves full screen. On entering a chapter during playback, the hidden heading updates without a live announcement (the transcript already follows).
