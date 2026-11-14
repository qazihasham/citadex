# ThemeCard

One Artifact theme shown as a small sample slide with its name, in Settings › Artifact themes. Clicking it opens the theme's editor. The sample is drawn by the Artifact scene renderer in that theme's own colours and fonts; everything around the sample is app chrome (`docs/GLOSSARY.md` › Artifact theme; `artifact-themes/README.md`).

- Provide `theme` (`{ id, name, builtIn, edited, isDefault }` plus its values for the sample), `onOpen`, and `onAction(action)`.
- **The sample** is the same fixed content slide for every theme, so themes compare like for like: the title "How sleep shapes memory", three short bullets, the yellow highlighter on one phrase, and an empty picture frame in the theme's frame shape. It is a still, at 16:9.
- **Below the sample:** the name (TruncatedText) and, on the same line at the end, a "Default" Badge when it is the default. A second line in `meta` says "Built in", "Built in · Edited" or "Your theme", and gives the default Illustration style ("Built in · Vector").
- **Row menu** (⋯, "More options for {name}"): Edit, Set as default (hidden on the default), Duplicate, then Rename and Delete (your themes only) or Restore default (edited built-ins only). Delete and Restore default open a confirmation Dialog.
- Cards sit in a CardGrid (`card-min` columns), default theme first, then built-ins in their order (Paper, Vivid, Bold, Calm, Whiteboard, Cozy, Academic, Night), then your themes by name.

## Reference

- **Built on:** the app's card surface (NotebookCard's container styles), Badge, TruncatedText, Menu, IconButton; the Artifact scene renderer for the sample (CIT-216).
- **Markup:** an `article` labelled by the name. The whole card is one `button` ("Edit {name} theme") except the ⋯ IconButton, which sits in the top-right corner over the sample's edge area, not over its text. The sample is an `img`-role element with `aria-label="Sample slide in {name}"`; its slide text is not read twice.
- **Styles (tokens only):**
  - Card: `surface-1`, 1px `line` border, `radius-2xl`, padding `space-3`; gap `space-3` between sample and text.
  - Sample: `aspect-ratio` 16 / 9 (a data value from the deck format), `radius-lg` (outer `radius-2xl` minus the `space-3` inset), clipped; a `hairline` `line` outline so light themes don't bleed into the card. The scene inside is the 1920×1080 canvas scaled to fit with `transform: scale()`, `transform-origin: top left`, never re-laid out at the small size.
  - Name: `label` at weight 600, `ink`. Meta: `meta`, `ink-subtle`.
  - ⋯: IconButton at `control-xs` on a `surface-2` fill (so it reads over any theme), `radius-pill`, `space-2` from the sample's corner.
- **States:**
  - Hover (inside `@media (hover:hover) and (pointer:fine)`): border `line-strong` and the card one step up (`surface-2`), `dur-hover-slow` `ease-standard`. The sample doesn't change.
  - Press: scale 0.985 (cards), `dur-press` `ease-out`.
  - Focus: the solid 2px `accent` ring around the card (`:focus-visible`).
  - Default: the Badge only; no border or colour change, so default never reads as selected.
  - Loading sample: a Skeleton at the sample's size until the theme's fonts are ready, so the sample never flashes in a fallback font.
- **Motion:** none beyond hover and press. Cards appear with the List stagger (35ms per card) on first load only. Reduced motion: no press scale, no stagger.
- **Keyboard and ARIA:** Tab reaches the card button, then its ⋯. Enter or Space opens the editor. The ⋯ menu follows Menu's keyboard rules.
