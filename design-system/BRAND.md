Citadex Navy is the interface of Citadex Notebook, a research notebook that turns sources into answers, audio, slides and study material. The chrome is a quiet navy-grey; colour is spent only on what people need to recognise — their projects and notebooks, the Studio tools, and the one action that matters on each screen.

## Content fundamentals

- Write in sentence case everywhere: "Generate now", "Add sources", "Customize Audio Overview". Product feature names keep their capitals (Audio Overview, Studio).
- Address the person as "you" and "your" ("Create Audio and Video Overviews from your documents"). The product never says "I".
- Buttons start with a verb and name the outcome: "Generate now", "New notebook", "Save to note", "Clear search". Never "OK", "Submit" or "Click here".
- Descriptions are one sentence that says what people get, not how it works: "A bite-sized overview to help you grasp the core ideas from your sources quickly."
- Status copy says what is happening and how long: "Generating · usually a few minutes". Confirm with the result: "Added to Studio", "Saved to notes".
- Errors say what went wrong and how to fix it, without blame: "Enter a full link, like https://example.com".
- Placeholders show an example, never the instructions; instructions go in the label or `hint`.
- No emoji, no exclamation marks outside the "New!" badge, no filler.
- Dates are written "Mar 18, 2026"; meta joins facts with a middle dot: "Mar 18, 2026 · 1 source".

## Themes

Dark (the navy palette here) is the only theme and is always on. Tokens are written so more named themes can be added later (light and others) by supplying another set of token values, without changing components. Never hard-code a value that only works in dark.

**Tokens only.** Nothing in the app is a literal value: every colour, font, text size, weight, spacing, size, radius, shadow, duration, easing, breakpoint and z-index comes from a design-system token. If a needed value is missing, add the token to the design system first (`design-system/reference/tokens.css.md` and `tokens.json.md`, plus its usage rule in BRAND.md), then reference it. This keeps a theme changer possible. It applies to the shadcn/ui primitives the app is built on (ADR 0006) as much as to Citadex's own components.

## Artifact themes

An **Artifact theme** is how videos and slide decks look. It is separate from the app's own Theme: the navy UI never appears inside a video or slide, and Artifact theme tokens never appear in the app UI. There are eight (owner, 2026-11-14): **Paper** (the first, calm warm paper; called Whiteboard until 2026-11-14), **Vivid**, **Bold**, **Calm**, **Whiteboard** (a real marker-on-board look), **Cozy**, **Academic** and **Night**. Each is one value set over shared tokens: its colours, fonts, title size and frame shape. Each also names a default Illustration style and a palette phrase that is added to every Illustration prompt, so pictures always match the slides; the user may still pick another Illustration style when generating. Layout, motion, the laser, the ring and the highlighter are the same in every theme.

- Tokens are named `--at-*` and set under `[data-artifact-theme="<id>"]`, with portrait overrides under `[data-aspect="portrait"]` (`reference/tokens.css.md`, `tokens.json.md` › `artifactThemes`). Scene components use only `--at-*` names, so swapping the attribute swaps the whole look.
- One Artifact theme drives both videos and slides, so a deck and a video made from the same Notebook in the same theme match.
- Canvas units: 1920×1080 landscape and 1080×1920 portrait. Sizes are written in those pixels and scaled with the canvas.
- Fonts are OFL and bundled with the app. They are never fetched at runtime.
- **Calm, never busy** (owner, 2026-11-13: clean and non-chaotic, in the spirit of NotebookLM's video overviews). One idea per slide; at most five bullets; one accent colour per slide plus ink, a second accent only for a contrast pair; one highlighter phrase at a time; a red laser pointer (not a mouse cursor) appears only to point at something the Presenter is talking about, then fades. Circles, underlines and highlights may mark things, but never cover the text, numbers or figure part they mark (owner, 2026-11-14).
- Colour roles: `at-paper` background, `at-ink` text, `at-ink-muted` captions and credits, `at-accent…at-accent-4` marker strokes. Accents are text only at bullet size or larger (`at-accent`, `at-accent-2`); `at-accent-3` and `at-accent-4` are never text.
- Motion: entrances use `at-ease-enter`, travel uses `at-ease-move`, crossfades `at-ease-fade`. Nothing enters from scale 0. Slide transitions are crossfade, gentle push or soft wipe, about a third of a second (shortened by the owner, 2026-11-14). **Default: gentle push with a pause** (owner, 2026-11-14, CIT-204). The yellow highlighter is the main way to mark a key phrase; the sound under them is a quiet generated whoosh or a short pause.
- Grounding: an Illustration never carries text, numbers or charts (`docs/GROUNDING.md` rule 10). A Source figure always shows its caption credit (`Figure 3 · Author, Year`) in `at-text-caption`.
- The scene parts are specified in `components/Scene.md`.

## Colour

The palette has four layers. Keep them apart; no colour belongs to more than one.

1. **Navy-grey chrome** for everything structural. Page on `bg`; panels, cards and lists on `surface-1`; tonal buttons, chips and tiles on `surface-2`; selected tabs and segments, tags and hovered tiles on `surface-3`; floating lists on `menu-surface` (`surface-2`) with the `menu-highlight` (`selected`) row; switch and slider tracks on `surface-4`; sheets on `surface-sheet`. Hairlines are `line`, control borders `line-strong`, checkbox outlines and dashed targets `line-focus`. Text is `ink`, secondary text `ink-muted`, metadata and placeholders `ink-subtle` (4.5:1 or better on every surface up to `surface-3`; never text on `surface-4`).
2. **Interface colour** — one `primary` action per screen with `on-primary` text (New notebook on Home, Generate now in a sheet, Send in the composer; switch-on and the slider fill too), the periwinkle `accent` for selection and focus, and the status colours. Every other button is `tonal` or `ghost`.
3. **Tool hues** — `cobalt`, `indigo`, `berry`, `teal`, `brick`, `forest`, `amber`, `gold`, `slate` — one per Studio tool. A tool's hue fills its tile icon, its sheet header and every output it makes. They are part of the interface and are never given to a project or notebook.
4. **Project hues** — `project-ruby`, `project-copper`, `project-bronze`, `project-moss`, `project-pine`, `project-ocean`, `project-violet`, `project-plum`, `project-wine`, `project-cocoa`, plus the neutral `project-none`. They belong to people's content: a project's cover and the AppIcon of every notebook in it. They are deeper and quieter than the tool hues and sit at least a clearly visible step (an OKLab distance of at least 0.06) from every tool hue, `primary`, `accent` and status colour, so a notebook never reads as a tool or a state.

Keep the Project hues subtly richer with a gentle increase in saturation, preserving their existing hue identities and deep lightness. White text and icons on every Project hue retain at least 7:1 contrast; `project-none` stays a warm neutral.

Colour flows down from projects:

- You give a project one project hue. Every notebook inside it uses that same token for its AppIcon (`color: project.color`). Notebooks in one project are told apart by their icon, not by shade.
- A notebook outside any project uses `project-none`, a warm neutral.
- Outputs and sheets take the hue of the tool that made them, never the notebook's.

Saturated hues fill tiles, covers and the icons on them (always `on-saturated` white). They never fill buttons, panels or backgrounds, and never colour text. Tags and filter chips are the person's own words and carry no colour or dot at all.

Selection and focus use `accent`: focus rings, checked boxes, radio dots, the selected option's `selected` fill with a `selected-line` border. Status colours (`success`, `warning`, `danger`, with their `-soft` fills) appear only in Alerts, Badges, field errors, a TextField's soft-limit counter (`warning`), and the `danger` and `warning` Buttons of a destructive confirmation; outside Buttons always with an icon and a word.

## Typography

Set everything in the platform's system font (`--font-sans`): SF Pro on Apple devices, Segoe UI Variable on Windows, Roboto on Android. It ships optical sizing, size-specific tracking and hinting tuned for screens, loads instantly, and makes the app feel native on every device. Use `--font-mono` (SF Mono, Menlo, Consolas) only for code and file paths.

Hierarchy comes from size, weight and leading together. Large text is tracked tighter and set with tight leading; small text is left at zero or opened slightly.

- `display` (40/1.1, 600, −0.022em) — the notebook title, once per screen.
- `page-title` (26/1.2, 600, −0.018em) — section headings.
- `sheet-title` (20/1.3, 600) for section headings inside a page (Settings, Setup), `dialog-title` (17/1.3, 600) for every Dialog and Studio sheet, and `project-title` (20/1.22, 600).
- `card-title` (18/1.3, 500; two lines at most) and `panel-title` (16/1.3, 600).
- `body-lg` (17/1.65) for reading text such as the notebook summary, kept under `measure` (about 72 characters); `body` (15/1.5) for UI text; `field` (14/1.35, 400) for the text inside fields and `field-label` (14/1.35, 500) for the label above them; `row-title` (15/1.35, 600) for a row that holds labelled fields (HostRow's "Host 1"); `group-label` (16/1.3, 600) for a group of labelled fields inside a page section (Settings › Default Line-up › "Hosts"), while groups inside sheets and dialogs keep `field-label` because their title is only 17px. So a page section reads `sheet-title` 20 › `group-label` 16 › `row-title` 15 › `field-label` 14; `label` (14/1.35, 500) for buttons, tabs, chips and tiles.
- `meta` (13), `caption` (12, 500, +0.005em), `menu` (14, 400) for rows in Menus and every floating list, `overline` (12, 600, uppercase, +0.06em) for section labels, `badge` (11, 600).

Sizes are in `rem`, so the whole interface grows with the reader's text-size setting; controls use `min-height` so they grow with it instead of clipping. Fields use the `field` style (14px) on desktop. Every role above is a named text utility in the app (`text-caption`, `text-meta`, `text-body`, …); the framework's own sizes (`text-sm`, `text-base`, `text-lg`) are never used, and a role with no defined size is a bug, not a fallback. Under 600px `display` steps down to 30px and `page-title` to 22px. Bold keywords in long text use weight 600 in `ink`; never colour them.

## Space, shape and depth

- Every spacing value comes from a 4px grid: `space-1` 4 · `space-2` 8 · `space-3` 12 · `space-4` 16 · `space-5` 20 · `space-6` 24 · `space-7` 32 · `space-8` 40 · `space-9` 48 · `space-10` 64. Never use a value between steps.
- Use three insets. 16px (`space-4`) for panels, compact sheets and phone gutters; 20px (`space-5`) for cards; 24px (`space-6`) for desktop gutters; Dialogs and Studio sheets use `dialog-inset` (20px; 16px below `bp-compact`). A header, body and footer inside one surface share the same inset so their edges line up.
- Gaps: 8px between a label and its control and between items in a row of chips or buttons; 12px between cards; 16px between groups in a panel; `dialog-gap` (16px) between stacked fields in a Dialog or sheet; 40px between page sections. Rows inside one group (sources, outputs, checkboxes) sit flush and get their rhythm from their own height.
- A title gets at least as much space below it as the inset beside it, so it reads as the heading of what follows rather than squeezed against it.
- Pull icon-only buttons 8px into the corner they sit in (negative margin) so the glyph, not the invisible 40px hit area, lines up with the content edge. Rows that hover (checkbox rows, source rows) extend 12px past the content edge for the same reason.
- Radii grow with the surface: `radius-xs` checkboxes → `radius-sm` small icons and menu items → `radius-md` inputs, chips, 48px icons → `radius-lg` menus, alerts, tiles → `radius-xl` option and suggestion cards, lists → `radius-2xl` cards and panels → `radius-3xl` sheets. Buttons, tabs, segments, the composer and toasts are pills (`radius-pill`). When one rounded shape sits inside another, the inner radius is the outer radius minus the inset between them.
- Depth comes from lightness, not shadow: each step up the surface scale is one layer closer. Shadows are reserved for things that float: `shadow-pop` (menus, toasts, tooltips), `shadow-sheet`, `shadow-composer`, and `shadow-tile` on saturated icons. Buttons and controls never cast a shadow or glow, the primary Button included: it is a flat `primary` fill.
- Materials: the app bar is translucent `chrome` with a 20px backdrop blur so content scrolls visibly under it; a dialog's `scrim` blurs the page 8px. Under reduced transparency both turn solid.
- Controls are at least 40px tall (`control-md`) and grow to `touch-target` 44px on touch screens. Tiles are 48px (`control-lg`). Every field is `field-h` (40px), and Dialog footer buttons, the Studio "Generate now" included, are `md` (40px). Compact icon buttons inside dense rows and floating toolbars are `control-xs` (28px) with a 16px icon; on touch screens their hit area still reaches `touch-target`.

## Layout and responsiveness

- Three size classes: compact under `bp-compact` (600px), medium up to `bp-medium` (1024px), expanded above it. Page content stops at `content-max` (1440px) and centres; reading text and the chat column stop at `measure`.
- Page gutters: 16px compact, 24px medium and expanded, plus the device's safe-area insets.
- Grids never set a column count. Cards use `Citadex.CardGrid` (as many 240px-minimum columns as fit), Studio tiles 168px-minimum, suggestions and option cards 176px-minimum. On a phone each falls to one column by itself.
- Components respond to the width they are given, not the window: a sheet narrower than 560px tightens its inset and gives its two footer buttons a shared full-width row; a composer narrower than 480px hides its source count; a list narrower than 480px hides row tags.
- App bar: one row when expanded; tabs move to a second row at medium; at compact the order is brand and actions, then tabs (scrolling sideways with an edge fade), then a full-width search.
- Notebook screen: Sources | conversation | Studio side by side above 900px; below it the conversation comes first and the panels stack under it at full width. See Panels.
- **Dialog sizes (owner, 2026-11-11):** every Dialog and Studio sheet takes one of three widths, never its own: `dialog-w-sm` (26rem) for confirmations, renames and one-field forms; `dialog-w-md` (32rem) for forms (Add role, New project); `dialog-w-lg` (40rem) for lists, search and Studio sheets (Search your Library, Add sources, Bibliographic details, Duplicate compare, Deep Dive Audio; owner, 2026-11-11). Content that doesn't fit side by side stacks; the Dialog doesn't widen. A centred Dialog keeps at least `dialog-edge` (40px) from the window's top and bottom; taller content scrolls inside its body, with the header and footer fixed. A Dialog title is one line and ends in "…" with a Tooltip when it doesn't fit (TruncatedText).
- Dialogs are centred above 600px. Below it they rise from the bottom edge as full-width sheets with square bottom corners.
- Text never overflows its box: single-line titles truncate with an ellipsis, card titles clamp to two lines, and long labels in chips shrink before anything is clipped. Any name that can be cut (Projects, Notebooks, Sources, Chats, Artifacts) is shown with TruncatedText, which ends it with "…" and shows the full name in a Tooltip on hover or focus. Unbroken strings break anywhere rather than overflow. Nothing scrolls sideways except tabs and the image picker, which both show an edge fade.

## Panels

Sources and Studio are side panels, and both collapse to a rail; any new tool that sits beside the conversation (Notes, Citations, Outline, Chat history) is built the same way, from `Citadex.Panel` and `Citadex.PanelSection`.

**Anatomy.** Header → scrolling body → optional footer, on `surface-1` with a `line` border and `radius-2xl`.

- Header: at least `panel-header` (56px) tall; `panel-title` (16px, 600) on the left; on the right, at most two action IconButtons followed by the collapse button, pulled 8px into the corner. A `line` hairline separates it from the body.
- Body: scrolls on its own; the header and footer stay put. 16px inset on every side.
- Footer (optional): one row of actions pinned under a hairline, 12px top and bottom, 16px sides; buttons share the row equally. Use it for the panel's one recurring action ("Add sources", "Add note"), not for status.

**Rhythm.**

- 16px between groups in the body: a row of buttons, a ResearchBox, a list.
- Rows inside a group (SourceRow, OutputRow, Checkbox) sit flush; their own 40–56px height sets the rhythm. They extend into the inset so their hover fills the width while their text stays on the 16px line.
- Group related content with PanelSection: a 13px, weight 600 `ink-muted` title, 12px to its content, an optional single action at the end. Consecutive sections are divided by a hairline with 16px on each side.
- Grids inside a panel (Studio tiles) use 8px gaps and fall to as many columns as fit: two at the default width.

**Conversation header.** The centre column (the Conversation panel) gets the same header as the side panels: `panel-header` tall, `panel-title` text (the Chat title, truncated with TruncatedText), and a `line` hairline under it, so the title reads as the panel's heading and not as part of the conversation.

**Size.**

- Default width `panel-w` 360px; each side panel is resizable on its own, between `panel-min` 280px and `panel-max` 560px, as long as the conversation keeps `conversation-min` (30rem), by a handle on its inner edge (the edge facing the conversation). The conversation column stays centred in whatever space is left. Widths are remembered across launches; a double-click on the handle restores 360px.
- Below `panel-min`, collapse to a `panel-rail` (56px) rail: the expand button, a short divider, then one IconButton per primary item (each Studio tool, for example), 4px apart. Rail buttons open the item directly and have tooltips.
- From 900px down, panels stack under the conversation at full width and do not collapse to rails.

**Content rules.**

- One job per panel, named with a noun ("Sources", "Studio", "Notes").
- An empty panel or section keeps its header and says what will appear there and how to add it, with the action that adds it.
- Loading content shows Skeleton rows the height of real rows; never a full-panel spinner.
- Panels never nest, never scroll sideways, and never contain a second primary button — the screen's primary action lives in the composer or a sheet.

**Scrollbars.** Every scrolling area uses the same thin scrollbar: 8px wide (`scrollbar-width: thin` plus the `::-webkit-scrollbar` equivalent), no arrow buttons, a transparent track, and a `line-strong` thumb with `radius-pill`, 2px clear of the track edges (a transparent border), turning `ink-subtle` on hover. It sits 4px in from the panel's or card's edge, never touching content or the border: scrolling areas reserve its room with `scrollbar-gutter: stable` so content doesn't shift when it appears.

**Checklist for a new panel.** Noun title · collapse button with an "Expand/Collapse …" label · 16px inset everywhere · groups 16px apart, rows flush · sections via PanelSection · at most two header actions · rail items chosen · empty, loading and error states written · tested at 280, 360 and 560px and stacked on a phone.

## Motion

Motion confirms what people did; it is never decoration on things used dozens of times a day.

- Press: every pressable scales to 0.97 on pointer-down in 160ms (cards 0.985).
- Curves: `cubic-bezier(.23,1,.32,1)` (strong ease-out) for anything entering or responding; `cubic-bezier(.32,.72,0,1)` for the switch knob. Never ease-in.
- Durations: press 160ms, hover colour 160–220ms, menus and tooltips 125–180ms growing from their trigger, dialogs 300ms in and 170ms out (scale from 96.5% with a 4px blur that clears), toasts 320ms.
- Lists stagger 35ms per item on first load only. Tabs, filters and sorting swap instantly.
- Hover effects exist only where a real pointer can hover. Under reduced motion every movement becomes a short fade, and shimmer stops.

## States

- Hover: a `hover` wash or one step up the surface scale. Focus: a solid 2px `accent` ring 2px outside the control; inputs and Selects show an `accent` border plus the same solid 2px ring, never a soft halo or glow. Focus is never removed.
- Selected: `surface-3` for tabs and segments; `selected` + `selected-line` + a filled check for option cards; an `accent` ring + check badge for image tiles. Every selected state also changes shape or adds a glyph, so it reads without colour.
- Cited passage: a `passage` wash behind the quoted text (in the Source viewer, and on the Transcript line being played), always with a 2px `accent` bar or outline, so it reads without colour. Only one passage is marked at a time.
- Disabled: `surface-3` fill with `ink-muted` text, no shadow, no press.
- Loading: a Spinner inside the control that started the work, with words for what is happening.

## Iconography

Icons come from lucide-react, the one icon set used across the app: 24px grid, 1.75px stroke (2 on saturated tiles), round caps and joins, drawn in `currentColor`. Use the `Icon` component (see `components/Icon.md`) instead of importing a lucide icon inside a screen, so the stroke and size stay consistent. Icons on saturated hues are white; elsewhere they take `ink-muted` and become `ink` when active. Every icon-only button has an `aria-label`, which also becomes its tooltip. No emoji, no filled or duotone icons.

The Citadex mark (to be added at `assets/Logos/citadex-mark.svg`) is drawn in `mark-ink` on a `mark` tile; in the app bar it sits at 32px beside the name in 20px weight 600 (17px on phones).

## Accessibility

- Text pairs meet 4.5:1 on the surfaces their token notes name; icons, control borders and focus rings meet 3:1.
- White icons on `amber` and `gold` pass 3:1 but white text would not; never put text on them.
- Status is never colour alone: Alerts carry an icon and a title, field errors an icon and a sentence, Tags a word.
- Every control is a real `button`, `a`, `input` or `select` with a visible or accessible label; toggles expose `aria-pressed`, `aria-checked` or `role="switch"`.
- Respect `prefers-reduced-motion`, `prefers-reduced-transparency` and `prefers-contrast: more` (stronger borders and outlined app icons).

## Using the components

Each component has a spec in `components/<Name>.md`. The app builds every component on shadcn/ui (Radix primitives, Tailwind v4, lucide-react; ADR 0006). The tokens are its theme, so components use only token-backed Tailwind classes, never raw values. The original implementation in `reference/` stays as the source for exact values, states and motion: a spec's `cx-` styles describe how the component looks, and the app reproduces that look on the shadcn base. Build screens from these components rather than restyling raw elements. When a screen needs a component that does not exist, design it with the `emil-design-eng` skill following these rules, add its spec to `components/` first, and only then build and use it. The `citadex-ui` skill lists the exact steps.

- Home: AppBar (`tabs`, `search`, `end`) → CardGrid of ProjectCards (each shows its notebook count and opens the project) → Recent Notebooks (a CardGrid cut to one row: as many NotebookCards as fit, most recent first) → Chip filters → CardGrid of NotebookCards, or a List of ListRows → EmptyState when nothing matches. A new or edited Project picks its colour with a ColorPicker beside its name field.
- Notebook: left Panel with a ResizableSplit: Sources (SearchField "Search your Library", PanelSection of SourceRows, footer "Add sources") above Chats (a list of Chats and "New chat") · centre view: the Chat (ChatMessages with CitationChips, then the Composer), or the SourceViewer with Back, or the podcast view · Panel "Studio" (PanelSection with a StudioGrid, PanelSection "Artifacts" of OutputRows, including running jobs).
- Podcast view (centre): PodcastPlayer → an ordered list of TranscriptLines → VerificationReport, closed.
- Setup (first run): page title → a List of SetupChecks in run order → one primary "Continue" Button, enabled when every required check has passed.
- Settings: page title → Tabs (General, Voices, Video, Slides, Artifact themes; tabs with nothing in them yet show an EmptyState, "Settings to be added") → titled sections, each a List: "Default Line-up" (SegmentedControl for the Host count, then one HostRow per Host, with a hint saying why any count is greyed out), "Roles" (ListRows with a ⋯ Menu each, a tonal "Add role" Button and "Restore all defaults" as a ghost Button). Confirm deletes and restores with a Dialog. No primary Button: changes save as they're made.
- Studio sheets: Dialog → Sheet with OptionCards, Select, SegmentedControl, TextField, Chip ideas, Switch, and a footer with one primary Button, "Generate now" (no "Generate later", no estimate; owner, 2026-11-10). Confirm with a Toast.

**Intentional additions** — not on the current screens, included because the product will need them: RadioGroup (sharing permissions), Slider (question counts), Tooltip (names for icon buttons), Alert (sync, limits, file errors), Skeleton (loading), Progress (source limits), Tag (the person's own neutral labels) and the `danger` Button and status Badges.

## Density and standing preferences

The owner's standing choices (2026-11-10), from repeated feedback. Every new screen, component and ticket follows them; reviewers reject work that doesn't.

- **Compact, not oversized.** Floating lists, Dialogs and fields were all reported as "gigantic". Desktop UI uses the compact scale: 36px menu rows with 14px text, 40px fields with 14px text and 14px labels, 17px Dialog titles, 20px Dialog insets and 16px gaps. Larger sizes are only for page titles and reading text.
- **Calm focus.** A focused text field (TextField, SearchField, Select, VoicePicker, textarea) shows only a 1px `accent` border, with no outer ring. Every other control shows the 2px `accent` ring, and only for keyboard focus (`:focus-visible`). Menus opened by pointer start with no row highlighted; opened by keyboard, the first row is highlighted.
- **Size by role, from one token set.** Each kind of surface (floating list, Dialog, field, panel) owns one set of tokens and one shared style. Change the token and every instance follows; no instance sets its own size, padding, radius or colour.
- **One navy family.** Floating surfaces and highlights use the navy chrome (`surface-2`, `selected`), never a lighter neutral grey that stands apart from the panels.
- **Nothing touches the window edge.** Menus, popovers, Select lists, hover cards and tooltips keep `float-edge` (12px) clear of the window, and flip or shift to stay inside it.
- **Long names end in "…" with the full name on hover** (TruncatedText). Never a hard cut.
- **Every ⋯ button is "More options"** (owner, 2026-11-11). Its tooltip reads exactly "More options" on every screen; its accessible name is "More options for {name}" (IconButton `context`, Menu `triggerContext`), so screen readers can tell rows apart. Never "Options for…", "More actions for…" or a name in the tooltip. Any new ⋯ button follows this.
- **Action labels have no trailing "…"** ("Tags", not "Tags…"), even when they open a Dialog.
- **Big targets for small controls.** In a pick list, the whole row (icon and name) toggles its checkbox, not only the box.
- **Controls stay put.** Readouts that change (zoom level, page count) sit in fixed-width slots, so buttons never move.
- **Symmetry.** What one side panel can do (collapse, resize), the other can too; panel headers look the same in all three columns.
- **Every area has a name** in `docs/GLOSSARY.md` › Screens and areas, used in tickets, specs and as `data-area` in code.

## Floating lists and layers

- **One list style.** Menus, Select lists, the VoicePicker list and TagPicker suggestions are one design, owned by Menu (`components/Menu.md` › List style) and driven only by the `menu-*` tokens and the `menu` text style. Change those tokens and every floating list follows. No floating list sets its own row height, padding, radius or text size.
- **Density.** Floating lists are high-frequency, pointer-first surfaces: 36px rows (`menu-row`), a 4px inset, 14px text. Their colours are tokens too (`menu-surface`, `menu-line`, `menu-highlight`), in the same navy family as the panels and selection, never a lighter neutral grey. Under `pointer: coarse` rows grow to `touch-target`.
- **Window edge.** Every floating surface passes `float-edge` as its collision padding, so it never sits closer than 12px to the window edge.
- **Layers.** `z-sticky` < `z-dialog` < `z-menu` < `z-toast`. Anything that floats from a trigger (menus, popovers, Select lists, hover cards, tooltips) sits above Dialogs and Sheets, because it can be opened from inside one.
- **Fixed-width readouts.** A value that changes in place between controls (a zoom level, a page count) sits in a fixed-width slot with `tabular-nums`, so the controls beside it never move. ZoomField uses `zoom-field-w`.
- **Figure previews.** A figure image inside a floating card (CitationChip) is capped at `figure-preview-max-h` (16rem) and keeps its aspect ratio (`object-fit: contain`). Only while it loads is that height reserved, with a Skeleton.
