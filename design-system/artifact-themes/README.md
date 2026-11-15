# Artifact themes

**Only for videos and slide decks.** An Artifact theme is the look of the Artifacts Citadex renders: video scenes and slide pages. It is never used in the app's own interface. The navy app UI (`../BRAND.md`, `../reference/tokens.css.md`, `../components/`) never appears inside a video or slide, and nothing in this folder is ever used in the app UI.

Terms come from `docs/GLOSSARY.md`: Artifact theme, Illustration, Illustration style, Presenter, Focus.

## What is where

| File | Holds |
| --- | --- |
| `README.md` (this file) | The rules for every Artifact theme |
| `tokens.css.md` | The `--at-*` tokens: shared values, the eight theme blocks and portrait overrides |
| `tokens.json.md` | The same tokens with usage notes; each theme's default Illustration style and Illustration palette |
| `Scene.md` | The one component: a slide or video scene and its parts (title, bullets, frames, laser, ring, highlighter) |
| `Layouts.md` | The 27 Slide layouts a Scene can use (Title, Statement, Big number, Steps, Code…), their fields, limits, 16:9 and 9:16 arrangements, and the rules for choosing them (owner, 2026-11-15) |

The app-UI design rules still apply where they say so: tokens only (no literal values), the 4px grid, never ease-in, and no glow on controls. Everything else here is specific to Artifacts.

## The themes

There are eight (owner, 2026-11-14). Each sets its own colours, fonts, title size and frame shape over shared tokens.

| Theme | Fonts (display / body) | Look | Default Illustration style |
| --- | --- | --- | --- |
| Paper | Kalam / Atkinson Hyperlegible Next | Calm warm paper, dark ink. The first theme, called Whiteboard until 2026-11-14 | vector |
| Vivid | Fredoka / Nunito | Sky-tinted background, saturated friendly accents | cartoon |
| Bold | Space Grotesk / Inter | Energetic: big geometric titles, violet and pink | gradient geometric |
| Calm | Plus Jakarta Sans / Inter | Clean explainer look, soft cool grey, muted accents | flat design illustration |
| Whiteboard | Shantell Sans / Lexend | A real whiteboard: white board, plain informal lettering (the marker fonts were too stylised, owner 2026-11-14) | marker outline |
| Cozy | Quicksand / Nunito | Warm cream, terracotta and sage, soft and rounded | soft 3D clay |
| Academic | Source Serif 4 / Source Sans 3 | Ivory, serif titles, navy and burgundy, for talks | monoline with one spot colour |
| Night | IBM Plex Sans | Dark charcoal, cyan and lime | tech hard-outline |

## Rules

- **One theme drives both** videos and slide decks, so a deck and a video from the same Notebook in the same theme match.
- **Customisable:** the user can change each theme's colours, fonts and default Illustration style in Settings › Artifact themes (owner, 2026-11-14), with Restore default.
- **One seed per video:** every Illustration in one video uses the same seed with the style's form-only sheet (CIT-206 method B), and each new video gets a new seed, so pictures match within a video and vary between videos.
- **Illustrations match the theme.** The theme names a default Illustration style, which the user can change when generating. The theme's `illustrationPalette` is always added to every Illustration prompt, so pictures use the slide colours whatever the style.
- **Tokens:** named `--at-*`. Shared values sit on `[data-artifact-theme]`, theme values on `[data-artifact-theme="<id>"]`, and portrait overrides on `[data-aspect="portrait"]`. Scene code uses only `--at-*` names, so changing the attribute changes the whole look.
- **Pages from a deck Source** (Slides to video) keep their own look: no theme colours or fonts. They are letterboxed on `at-source-matte`, and cues use the shared laser and emphasis tokens with `at-source-highlight` for the highlight.
- **Canvas units:** 1920×1080 landscape and 1080×1920 portrait. Sizes are written in those pixels and scale with the canvas.
- **Fonts** are OFL. They are bundled with the app and never fetched at runtime.
- **Calm, never busy** (owner, 2026-11-13: clean and uncluttered, in the spirit of NotebookLM's video overviews).
  - One idea per slide, and at most five bullets. These are the defaults; Slide instructions can loosen them to about 8 bullets with one level of sub-bullets. Text never shrinks below `at-text-bullet`; what doesn't fit goes to a new slide (owner, 2026-11-14).
  - One accent colour per slide plus ink; a second accent only for a contrast pair.
  - One highlighter phrase at a time.
- **Pointing** (owner, 2026-11-14):
  - A red laser dot (not a mouse cursor) and a generous hand-drawn ring can be used together or alone. Each point is quick: it appears, holds briefly, then fades out fast (owner, 2026-11-14).
  - Circles, underlines and highlights never stay over the text, numbers or figure part they mark.
  - The yellow highlighter is the main way to mark a key phrase.
  - Pointing is used only on slide text, where positions are exact. Not on Illustrations, and not into Source figures (skipped for later; see `docs/BACKLOG.md`).
- **Colour roles:**
  - `at-paper` is the background, `at-ink` the text, and `at-ink-muted` captions and credits.
  - `at-accent` to `at-accent-4` are marker strokes.
  - Only `at-accent` and `at-accent-2` may be text, and only at bullet size or larger. `at-accent-3` and `at-accent-4` are never text.
- **Motion:**
  - Entrances use `at-ease-enter`, travel uses `at-ease-move`, and crossfades use `at-ease-fade`. Nothing enters from scale 0.
  - Slide transitions are crossfade, gentle push or soft wipe, each about a third of a second.
  - **The default is a gentle push with a pause** (owner, 2026-11-14). The other sound choice is a quiet generated whoosh.
- **Grounding:**
  - An Illustration never carries text, numbers or charts (`docs/GROUNDING.md` rule 10).
  - A Source figure always shows its caption credit (`Figure 3 · Author, Year`) in `at-text-caption`.
