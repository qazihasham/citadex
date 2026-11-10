# TruncatedText

A name that may not fit its space: it ends with "…" and shows the whole name in a Tooltip. Use it for every Project, Notebook, Source, Chat and Artifact name, and for any title that can be cut.

- Provide `text`, optional `lines` (1 default; 2 for card titles) and `as` (the element, `span` default; `h3` on cards). Other props pass through (className for the type style).
- When the text fits, it renders plainly with no Tooltip. When it is cut, hovering (after the Tooltip delay) or keyboard focus on its interactive parent shows the full text.
- Unbroken strings (a long name with no spaces) break anywhere, so they end in "…" instead of running past the edge.
- The full text is always in the accessible name; the Tooltip is for sighted pointer users only.

## Reference

- **Built on:** the app's Tooltip (shadcn tooltip). No new primitive.
- **Markup:** the element named by `as`, with `truncate` (1 line) or `line-clamp-2` (2 lines) and `overflow-wrap: anywhere`. On pointer enter or focus it compares `scrollWidth`/`scrollHeight` with its client size, and opens the Tooltip only when cut.
- **Styles:** inherits the type style from its parent or className; the Tooltip uses its own spec (`surface-3`, `shadow-pop`, `float-edge` collision padding), wrapping long names at `popover-w`.
- **Motion:** the Tooltip's own.
- **Keyboard and ARIA:** not focusable itself; the row or card link around it carries focus. No `title` attribute (it would double the Tooltip).
