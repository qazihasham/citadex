# Equation

LaTeX shown as typeset maths, wherever the app shows Source text: the Source viewer's text view, hover cards, cited quotes and Notes.

- Provide `latex` and `display` (`inline` or `block`).
- Rendering uses KaTeX 0.19.1 (MIT). Its fonts ship with the app, so nothing loads from the network.
- **Inline:** sits on the text baseline, at the surrounding text size.
- **Block:** centred on its own line. When it's wider than the column, it scrolls sideways; it never shrinks.
- **Errors:** if KaTeX can't parse the LaTeX, the raw LaTeX shows in mono with the Tooltip "Couldn't render this equation". There is never an error box.
- **MathText:** a companion for plain Source text that may hold maths (text-view blocks, cited quotes in hover cards). It takes `text` and typesets:
  * `$$…$$` as block;
  * `$…$` and `\(…\)` as inline;
  * an enrichment equation passage's first line ("Equation (page N): <latex>") as block, with the label kept as plain text.

  Everything else stays plain text, and a single `$` (prices) is left alone. It uses Equation for each piece, so errors fall back the same way.
- **Accessibility:** KaTeX's MathML output is kept for screen readers (`output: 'htmlAndMathml'`).

## Reference

- **Built on:** `app/src/renderer/src/components/Equation.tsx` (new). It calls `katex.renderToString` with `throwOnError: false` and `strict: 'ignore'`.
- **Loading:** KaTeX's CSS comes in through `@import` in `global.css`. Its fonts come from `node_modules/katex/dist/fonts`, bundled by Vite.
- **Styles:**
  - Colour is inherited (`currentColor`).
  - Block: `margin: space-3 0`, padding `space-1 0`, and `overflow-x: auto` with the thin scrollbar.
  - Fallback LaTeX: `font-mono`, `text-meta`, `ink-muted`.
  - KaTeX's own layout is not overridden. Its sizes are relative (em), so they are allowed.
- **Motion:** none.
