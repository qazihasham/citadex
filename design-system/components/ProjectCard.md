# ProjectCard

A project: a group of related notebooks shown as a coloured cover with a count of the notebooks inside.

- Provide `title`, `count` (shown as a pill top-left), `updated` ("2h ago", shown as "Updated 2h ago") or a full `meta`, optional `description` (two lines at most), `color`, `pattern` (`rings`, `tiles`, `arches`), `href` and `onMenu`.
- `color` is one of the ten project hues: `project-ruby`, `project-copper`, `project-bronze`, `project-moss`, `project-pine`, `project-ocean`, `project-violet`, `project-plum`, `project-wine`, `project-cocoa`. The same token colours the AppIcon of every notebook inside the project. Tool hues are never used here.
- The whole card opens the project; the options button sits above it. A dark fade at the bottom keeps the text legible on every ground.
- Line art is abstract shapes only. Place cards in `Citadex.CardGrid`.

## Reference

Built on: semantic `<article>` and cover `<a>` elements, inline SVG project art, shared `Icon` and `IconButton` components.
