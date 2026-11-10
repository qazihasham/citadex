---
id: CIT-31
title: "DS · Build Icon, Spinner, Button, IconButton, Panel and PanelSection in the app"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-28]
blocks: [CIT-35, CIT-36, CIT-37]
related: [CIT-33, CIT-39]
duplicate_of: null
created: 2026-11-08T11:58:25Z
started: 2026-11-08T12:37:47Z
completed: 2026-11-10T23:22:30Z
canceled: null
updated: 2026-11-10T23:22:30Z
---

# DS · Build Icon, Spinner, Button, IconButton, Panel and PanelSection in the app

## Goal

Start the app's Citadex Navy component library with its first six components, built from their specs and reference, plus a dev-only gallery view for the owner's look check.

## Facts

* Icon and Spinner were added to this ticket on 2026-11-08: IconButton needs Icon, and Button's `loading` state needs Spinner.
* Specs: `design-system/components/Icon.md`, `Spinner.md`, `Button.md`, `IconButton.md`, `Panel.md`, `PanelSection.md`. Props: `reference/citadex.d.ts.md`; markup, states and motion: `reference/citadex.js.md`; styles: `reference/citadex.css.md`. Load the `citadex-ui` skill; read `BRAND.md`.
* One design-system folder in the renderer, one file per component, token variables only. IconButton's `label` is its accessible name and (until Tooltip, CIT-33) its `title`.
* Dev-only gallery (e.g. `?view=gallery`) showing every component in each state.

## Acceptance criteria

- [ ] Each component matches its spec's props and states.
- [ ] Component tests for each (render, props, keyboard and click, disabled and loading, accessible names, Panel collapse and rail).
- [ ] Only token variables in component code and CSS.
- [ ] Gallery renders in dev; a test checks it lists all six.
- [ ] `npm run check` passes. Claude opens the gallery and screenshots it.

## Human gate

Owner looks at the gallery.

## Comments

### 2026-11-08T12:47:10Z · Muhammad Hasham Qazi

**Review: passed (code); owner look pending.** Implementer: Codex `gpt-6-luna`, effort `high`, plus two small `--ephemeral` fixes at effort `medium` (~10K and ~14K tokens):
1. Lint failed on an unused import (Codex stopped after two patch errors).
2. Found in Claude's screenshot review: component styles weren't applied in dev. Vite injects CSS imported from TypeScript as inline `<style>`, which the strict CSP blocks. Fixed by loading `components.css` via `@import` in `global.css`; rule added to AGENTS.md.

Claude checked: `npm run check` passes (typecheck, lint, 26/26 tests); build passes; no hex colours or off-grid spacing in component code (only 1px hairlines and the 2px focus ring); hover gated by `(hover:hover) and (pointer:fine)`; press scale 0.97 with the ease-out curve; reduced motion respected; focus ring `accent`. Gallery screenshot: `C:\Citadex\spike-work\gallery-cit31.png` (open dev with `?view=gallery`). Small gap: the gallery doesn't show Panel's collapsed rail state (tests cover it). Commit in the log line above.

**Human gate:** owner looks at the gallery.

### 2026-11-10T23:22:30Z · Claude Code

**Done: the owner reviewed it (human gate passed, 2026-11-11).**
