# Scene

**Only for videos and slide decks** (see `README.md` in this folder); never used in the app UI.

One slide of a video, or one page of a slide deck, drawn in an Artifact theme. A video is an ordered list of Scenes played on a single timeline; a deck is the same Scenes without motion.

- Provide `slide` (its `layout` from `Layouts.md` and that layout's fields; for Bullets and Text and picture: `{title, kicker?, bullets[], illustration?, figure?}`), `aspect` (`landscape` | `portrait`), `artifactTheme` (`paper`, `vivid`, `bold`, `calm`, `whiteboard`, `cozy`, `academic` or `night`), and `state`: what the timeline says is visible at this moment (bullets shown, laser position, emphasis, highlight, transition and reveal progress).
- A Scene is a pure function of `state`. It never starts its own timers or CSS animations, so any moment can be drawn exactly, for the MP4 renderer as much as for live playback.
- One idea per Scene; at most five bullets. Either an Illustration or a Source figure, not both.

## Parts

| Part | What it is |
| --- | --- |
| Canvas | The paper: fills the frame with `at-paper`; content sits inside the safe area (`at-safe-x`, `at-safe-y`). |
| Kicker | Optional small label above the title, `at-font-body`, `at-text-kicker`, `at-ink-muted`. |
| Title | `at-font-display`, `at-text-title`, `at-weight-title`, `at-leading-title`, `at-ink`; `at-gap-title` below. At most two lines. |
| BulletList | `at-font-body`, `at-text-bullet`, `at-leading-body`, `at-ink`; `at-gap-bullet` between bullets; text indented `at-bullet-indent`. The marker is a short hand-drawn dash in the slide's accent, `at-stroke` wide. An emphasised word uses `at-weight-strong`. |
| IllustrationFrame | The Illustration image, `at-radius-frame`, `at-frame-shadow`, no caption (Illustrations carry no facts). |
| FigureFrame | A Source figure on an `at-paper-shade` matte with a 1px `at-line` edge, `at-radius-frame`, `at-frame-shadow`, and a caption strip below: the credit `Figure 3 · Author, Year` in `at-text-caption`, `at-ink-muted`. Never cropped; letterboxed on the matte. |
| Highlight | A highlighter sweep (`at-highlight`) behind one phrase in a bullet. |
| LaserPointer | A red laser dot, `at-laser-size` across in `at-laser`, with a translucent `at-laser-halo` twice its size. It sits on the point being discussed; the halo never hides what is under it. Hidden unless the timeline is emphasising something. (Replaced the mouse cursor, owner 2026-11-14.) |
| EmphasisRing | A hand-drawn ellipse in `at-stroke` `at-accent`, no fill, drawn around the target the laser stops on. It is deliberately generous: it encloses the target with `at-emphasis-clearance` to spare (never smaller than `at-emphasis-size`), so it reads as right even when the target position is approximate (owner, 2026-11-14), and its stroke never crosses the text, number or figure part it marks. Other marks (underlines, arrows) follow the same rule. |
| Reveal | Optional, at most once per video: the Illustration is uncovered behind a moving marker tip. |

## Layout

Each Scene uses one Slide layout from `Layouts.md` (27 layouts, owner 2026-11-15); the arrangement below is the Text and picture layout and the Bullets layout, and every layout follows the same safe area and tokens.

- **Landscape:** text column on the left (about 55% of the safe width), media on the right, `at-gap-column` between them. Without media the text column takes the full width, capped at 70% so lines stay readable.
- **Portrait:** title, then media, then bullets, stacked, `at-gap-column` between media and bullets. Bullets drop to three at most.

## Reference

- **Built on:** plain HTML and CSS in the render workspace (not shadcn: Scenes are output, not app UI). Styles come only from `--at-*` tokens under `[data-artifact-theme]` and `[data-aspect]` (`tokens.css.md` in this folder).
- **Markup:** a `section` per Scene with `data-artifact-theme`, `data-aspect` and an `aria-label` of the title; the title is an `h2`; bullets are a `ul`; images have `alt` text (Illustration: its concept; figure: its caption).
- **States driven by the timeline** (values are progress 0–1 computed from time, applied as inline `transform`, `opacity` or `clip-path`; never CSS transitions):
  * Bullet entering: opacity 0→1 and `translateY(16px)`→0 over `at-dur-bullet` with `at-ease-enter`; bullets on the same sentence stagger by `at-stagger`.
  * Laser and EmphasisRing are one quick gesture (owner, 2026-11-14): the laser fades in over `at-dur-laser-fade` and travels over `at-dur-laser-move` (`at-ease-move`); the ring starts drawing as the laser arrives, with no gap, over `at-dur-emphasis` (`at-ease-enter`, from 90% scale, stroke drawn on); both hold for `at-dur-emphasis-hold`, then fade out together over `at-dur-emphasis-out`. Nothing stays on top of the content after the point is made. A cue may give a target box (`[x, y, w, h]`, fractions of the image) instead of a point; the ring then encloses that box plus `at-emphasis-clearance`.
  * Highlight: `clip-path` sweep from the left over `at-dur-highlight`, `at-ease-enter`.
  * Transition between Scenes: crossfade (`at-dur-crossfade`, `at-ease-fade`); gentle push (the incoming Scene moves 8% of the canvas width while both fade, `at-dur-push`, `at-ease-move`); soft wipe (`clip-path` with a feathered edge, left to right, top to bottom in portrait, `at-dur-wipe`, `at-ease-move`).
  * Reveal: `clip-path` following the marker tip over `at-dur-reveal`, `at-ease-move`.
- **Sound at a transition:** a generated whoosh (filtered noise sweep, `at-dur-whoosh`, peak `at-whoosh-gain`) or a pause of `at-gap-pause` in the voice track.
- **Reduced motion** (live playback only): transitions become crossfades, the laser jumps instead of travelling, the reveal is skipped. The MP4 always uses the full motion.
