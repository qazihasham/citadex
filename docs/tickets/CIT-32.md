---
id: CIT-32
title: "DS · TextField with a soft character counter"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-28]
blocks: [CIT-37]
related: []
duplicate_of: null
created: 2026-11-08T11:58:26Z
started: 2026-11-08T12:47:26Z
completed: 2026-11-08T12:54:18Z
canceled: null
updated: 2026-11-08T12:54:18Z
---

# DS · TextField with a soft character counter

## Goal

Build TextField in the app, including a new soft character counter: it shows a live count against a recommended length, turns to a warning past it, and never blocks typing. Needed for Role instructions (about 300 characters recommended).

## Facts

* Spec: `design-system/components/TextField.md` (props `label`, `placeholder`, `hint`, `error`, `multiline`, `kbd`, `onAcceptSuggestion`). Claude adds the counter to the spec (prop and states, within BRAND.md) before delegating.
* Reference: `design-system/reference/citadex.css.md`, `citadex.js.md`, `citadex.d.ts.md`. Load the `citadex-ui` skill.

## Acceptance criteria

- [ ] TextField matches its spec, including multiline.
- [ ] Counter: shows "n / 300 recommended"-style text from the spec, switches to the warning state past the recommended length, still accepts more input, and is announced to screen readers politely.
- [ ] Component tests cover the counter states and that input beyond the recommendation is kept.
- [ ] Added to the dev gallery. `npm run check` passes.

## Comments

### 2026-11-08T12:54:17Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, no fix rounds. Claude checked: `npm run check` passes (typecheck, lint, 31/31 tests); gallery screenshot shows the counter under the recommendation ("46 / 300", `ink-subtle`), over it (`warning`, `alert-triangle`, "Longer than recommended", text kept), and the error state (danger border, icon, sentence). Live region announces only on crossing; `aria-describedby` covers hint, error and counter; tokens only; reduced motion respected. Commit in the log line above.
