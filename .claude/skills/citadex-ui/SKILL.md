---
name: citadex-ui
description: Build or change any user interface in this repo with the Citadex Navy design system — screens, components, panels, sheets, cards, styling, colours, spacing or motion. Use before planning, writing or reviewing any UI code.
---

# Citadex Navy UI

All UI in this project follows the Citadex Navy design system in `design-system/`. It is a growing set of rules, component specs and reference code, not a package to import. App code is written fresh in the project's framework from these references.

## What is where

- `design-system/BRAND.md`: the rules for colour, type, spacing, layout, panels, motion and accessibility. Source of truth.
- `design-system/components/<Name>.md`: one spec per component, with purpose, props and rules.
- `design-system/reference/`: the original implementation saved as Markdown. Read it for exact values, markup, states and motion. Never import or copy it in wholesale.
  - `tokens.css.md` / `tokens.json.md`: every token.
  - `citadex.css.md`: all component styles (`cx-` class prefix).
  - `citadex.js.md`: every component as a React function. `citadex.umd.js.md` is the same code as a UMD build; read `citadex.js.md` instead.
  - `citadex.d.ts.md`: each component's props.
  - `gallery.html.md`: example usage of every component.

## Before you write UI

1. Read `design-system/BRAND.md` once per session.
2. List every component the screen or change needs. Check each one against `design-system/components/`.
3. Use the existing component wherever one fits, even if it needs a new prop or variant. Read its spec, then its code in `reference/citadex.js.md` and its styles in `reference/citadex.css.md`.
4. If the app's component library already has that component, use it. If not, build it there first, faithful to the spec and reference, then use it in the screen.
5. If the design system has no such component at all, do not invent one inside the screen. Follow "Adding a component" below first.

## Adding a component

The design system grows with the app. A component exists in the design system before any screen uses it.

1. Load the `emil-design-eng` skill and design the component with it, inside BRAND.md's rules: tokens only, the right colour layer, the 4px grid, the motion and accessibility rules.
2. Write `design-system/components/<Name>.md` in the same format as the others (purpose, props, rules), and add a **Reference** section: markup structure, `cx-` class names and their styles using only tokens, every state (hover, focus, selected, disabled, loading), motion values, and keyboard and ARIA behaviour.
3. If it needs a new token, add it to `reference/tokens.css.md` and `reference/tokens.json.md`, and add its usage rule to BRAND.md.
4. If it introduces a pattern (a new screen layout or a new kind of surface), add a line to BRAND.md › "Using the components".
5. Then build it in the app's component library and use it.
6. In your reply, name the component you added and why no existing one fitted.

## Writing the code

- Tokens become CSS custom properties, named as in `reference/tokens.css.md` (`--surface-1`, `--space-4`, `--radius-2xl`, `--ink-muted`, `--font-sans`). Text styles are classes `cx-text-display`, `cx-text-page-title`, `cx-text-body`, `cx-text-meta`, etc. Component classes use the `cx-` prefix.
- Never hard-code a hex colour, a pixel spacing value off the 4px grid, a font family or a shadow. If a value is not a token, it is wrong.

## Rules that are easy to get wrong

- **Colour layers never mix.** Chrome = `bg`, `surface-1…4`, `surface-sheet`, `line*`, `ink*`. Interface = one `primary` action per screen, `accent` for focus and selection, status colours only in Alerts, Badges and field errors.
- **Tool hues** (`cobalt`, `indigo`, `berry`, `teal`, `brick`, `forest`, `amber`, `gold`, `slate`) belong only to Studio tools, their sheets and their outputs.
- **Project hues** (`project-ruby`, `-copper`, `-bronze`, `-moss`, `-pine`, `-ocean`, `-violet`, `-plum`, `-wine`, `-cocoa`) belong only to projects. A notebook's AppIcon uses its project's token exactly (`color={project.color}`); notebooks outside a project use `project-none`. Never give a notebook a tool hue or a tool a project hue.
- **Tags and filter chips have no colour or dots.** They are the person's own words.
- Saturated hues fill tiles and covers only, with white icons. Never colour text, buttons, panels or backgrounds with them.
- **Spacing:** 4px grid. Insets: 16px panels/compact sheets/phone gutters, 20px cards, 24px sheets/desktop gutters. Gaps: 8px label→control and between chips/buttons; 12px between cards; 16px between groups in a panel; 24px between fields in a sheet; 40px between page sections. A title gets at least as much space below it as the inset beside it.
- **Panels:** build every side panel from `Panel` + `PanelSection` (see BRAND.md › Panels): 56px header with hairline, 16px inset, groups 16px apart, rows flush, at most two header actions plus collapse, optional pinned footer, 360px default width (280–440), 56px rail when collapsed, stacked full-width below 900px.
- **Sheets:** `Sheet` (or `Dialog` for modal) with the tool's AppIcon, OptionCards/Select/SegmentedControl/TextField in the body, and a footer of `GenerationEstimate` + ghost "Generate later" + primary "Generate now".
- **Copy:** sentence case; buttons start with a verb ("Add sources"); no emoji; meta joined with " · "; dates "Mar 18, 2026".
- **Motion:** ease-out `cubic-bezier(.23,1,.32,1)`, press scale .97, never ease-in; respect `prefers-reduced-motion`. Hover styles only inside `@media (hover:hover) and (pointer:fine)`.
- **Accessibility:** every icon-only button has a label; text meets 4.5:1 on the surfaces its token allows; never signal state with colour alone.

## Before you finish

Check the change against this list: only tokens used · right colour family · spacing on the grid and matching the inset rules · one primary action on the screen · works at 375px, 900px and 1280px with no sideways scroll · keyboard focus visible · reduced motion respected · every component used has a spec in `design-system/components/`.
