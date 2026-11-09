---
id: CIT-51
title: "DS · Remove the old cx- component stylesheet"
status: Done
labels: [Improvement, design-system, ui]
milestone: M1
parent: null
blocked_by: [CIT-49, CIT-50]
blocks: []
related: [CIT-46]
duplicate_of: null
created: 2026-11-08T20:11:57Z
started: 2026-11-08T21:34:25Z
completed: 2026-11-08T21:41:58Z
canceled: null
updated: 2026-11-08T21:41:58Z
---

# DS · Remove the old cx- component stylesheet

## Goal

Finish the move to shadcn (ADR 0006): no hand-written component CSS remains, and screens and the gallery use only the rebuilt components.

## Acceptance criteria

- [ ] `components.css` is deleted, or reduced to the base and `cx-text-*` text styles if those are still needed, with a comment saying why.
- [ ] No `cx-` component class is referenced anywhere in `app/src`, except the text styles. Search to show it.
- [ ] Screens (App, Settings) and the gallery use only components from `components/index.ts`.
- [ ] `npm run check` passes.
- [ ] (Reviewer) Screenshots of the gallery and Settings at 375, 900 and 1280px show no sideways scroll and nothing unstyled.

## Out of scope

New components or screens.

## Comments

### 2026-11-08T21:41:57Z · Muhammad Hasham Qazi

**Review passed.** Model gpt-6-luna, effort high, one run. Commit `2e29e0d`.

* `components.css` is deleted, and screen layout classes are replaced by token Tailwind classes. The only `cx-` classes left are the `cx-text-*` text styles.
* Alert Dialogs focus Cancel on open, covered by a test.
* `npm run check`: 124 passed.
* Screenshots of Settings and the gallery at 375, 900 and 1280px: no sideways scroll (scroll width equals the viewport minus the scrollbar) and nothing unstyled.

This completes the shadcn/ui rebuild (ADR 0006): CIT-46 to CIT-51.
