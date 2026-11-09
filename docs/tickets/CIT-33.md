---
id: CIT-33
title: "DS · Select, Tooltip and SegmentedControl with disabled options"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-28]
blocks: [CIT-36]
related: [CIT-31, CIT-39]
duplicate_of: null
created: 2026-11-08T11:58:27Z
started: 2026-11-08T12:54:33Z
completed: 2026-11-08T13:04:15Z
canceled: null
updated: 2026-11-08T13:04:15Z
---

# DS · Select, Tooltip and SegmentedControl with disabled options

## Goal

Build Select, Tooltip and SegmentedControl in the app. SegmentedControl gains disabled options that show their reason, needed to grey out Host counts the machine can't run.

## Facts

* Specs: `design-system/components/Select.md`, `Tooltip.md`, `SegmentedControl.md` (options `{value, label, badge?}` today). Claude adds `disabled` and `disabledReason` to the SegmentedControl spec before delegating; the reason shows in a Tooltip on hover and keyboard focus.
* Reference: `design-system/reference/citadex.css.md`, `citadex.js.md`, `citadex.d.ts.md`. Load the `citadex-ui` skill.

## Acceptance criteria

- [ ] Each component matches its spec.
- [ ] A disabled segment can't be chosen by click or keyboard, stays focusable so its reason can be read, and shows the reason in a Tooltip; screen readers get it too.
- [ ] Component tests cover selection, keyboard navigation, disabled segments and the Tooltip.
- [ ] Added to the dev gallery. `npm run check` passes.

## Comments

### 2026-11-08T13:04:14Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, plus two small `--ephemeral` CSS fixes (effort `medium`, ~23K and ~14K tokens) for problems Claude found in browser checks:
1. `.cx-seg` had `overflow: hidden`, clipping the disabled segment's Tooltip; and `.cx-tip` couldn't wrap long reasons. Fixed (pill kept by rounding the end segments; tip wraps at max 20rem).
2. `.cx-seg` stretched to its parent's full width. Fixed with `width: fit-content`.

Claude verified in headless Chrome over DevTools: focusing the disabled "Hosts 4" segment shows its reason in a wrapped Tooltip above it, unclipped, and the reason is the button's accessible description; the pill hugs its segments. `npm run check` passes (typecheck, lint, 37/37 tests). IconButton now uses Tooltip instead of `title`.
