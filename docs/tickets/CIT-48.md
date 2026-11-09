---
id: CIT-48
title: "DS · Rebuild Select, SegmentedControl and TextField on shadcn"
status: Done
labels: [Improvement, design-system, ui]
milestone: M1
parent: null
blocked_by: [CIT-47]
blocks: [CIT-50]
related: []
duplicate_of: null
created: 2026-11-08T20:11:41Z
started: 2026-11-08T20:42:59Z
completed: 2026-11-08T21:05:42Z
canceled: null
updated: 2026-11-08T21:05:42Z
---

# DS · Rebuild Select, SegmentedControl and TextField on shadcn

## Goal

The form controls are rebuilt on shadcn/Radix. Select becomes a themed Radix Select instead of the native dropdown (ADR 0006).

## Facts

* Specs: `design-system/components/` Select.md (Radix, updated 2026-11-09), SegmentedControl.md (disabled options with a Tooltip reason and a hint line) and TextField.md (soft-limit counter, no focus halo).
* shadcn primitives: `select`, `toggle-group` for SegmentedControl, and `input`/`textarea` for TextField.
* Disabled Select options stay visible with their reason in the text ("Jess · used by Host 3").

## Acceptance criteria

- [ ] Select is built on Radix Select, matching its spec: visible label, check on the chosen item, disabled options with their reason, typing to jump, Esc returns focus to the trigger, and the list in a portal.
- [ ] SegmentedControl is built on Radix ToggleGroup (single). Disabled options keep `aria-disabled` and their Tooltip reason.
- [ ] TextField is built on shadcn input/textarea, keeping the soft counter and its warning state.
- [ ] Props stay the same, so Settings doesn't change. Tests assert behaviour and roles (choosing a Voice, a disabled Host count, the counter), and `npm run check` passes.
- [ ] These components' `cx-` rules are removed, and each spec's Reference gets a "Built on:" line.
- [ ] (Reviewer) In Settings, the Voice and Role Selects open a dark themed list and a used Voice shows as unavailable.

## Out of scope

Other components.

## Comments

### 2026-11-08T21:05:41Z · Muhammad Hasham Qazi

**Review passed.** Model gpt-6-luna, effort high, one run. Commit `b708b12`.

* Select is built on Radix Select. In the running app the Voice list is dark and rounded, with `surface-3`, a subtle highlight and a check on the chosen Voice. Used Voices ("Theo · used by Host 3") are dimmed and can't be chosen. The list flips upward when there's no room below.
* SegmentedControl is built on Radix ToggleGroup and keeps its disabled reasons. TextField is built on shadcn input/textarea and keeps its soft counter.
* jsdom polyfills are in `app/src/test-setup.ts`.
* `npm run check`: 120 passed.
