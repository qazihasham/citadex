---
id: CIT-49
title: "DS · Rebuild Menu, Dialog and Sheet on shadcn"
status: Done
labels: [Improvement, design-system, ui]
milestone: M1
parent: null
blocked_by: [CIT-47]
blocks: [CIT-51]
related: [CIT-35]
duplicate_of: null
created: 2026-11-08T20:11:42Z
started: 2026-11-08T21:19:19Z
completed: 2026-11-08T21:34:24Z
canceled: null
updated: 2026-11-08T21:34:24Z
---

# DS · Rebuild Menu, Dialog and Sheet on shadcn

## Goal

Menu, Dialog and Sheet are rebuilt on Radix, which brings its own focus trapping, portals and collision handling (ADR 0006).

## Facts

* Specs: `design-system/components/` Menu.md, Dialog.md and Sheet.md (including Sheets without a tool icon for Settings confirmations).
* shadcn primitives: `dropdown-menu` for Menu, and `dialog` for both Dialog and Sheet.
* Today's Menu was hand-built with a portal, fixed position and flipping (CIT-35); Radix replaces all of that.

## Acceptance criteria

- [ ] Menu is built on Radix DropdownMenu. Item highlight uses `hover`, it has `shadow-pop`, the entrance motion is as in the spec, and it flips near the bottom of the window.
- [ ] Dialog and Sheet are built on Radix Dialog: focus trap, Esc to close, focus returns to the trigger, scrim, footer actions on the right, and `shadow-sheet`.
- [ ] Props stay the same, so the Settings › Roles menus and confirmations don't change. Tests assert behaviour and roles, and `npm run check` passes.
- [ ] These components' `cx-` rules are removed, and each spec's Reference gets a "Built on:" line.
- [ ] (Reviewer) In Settings › Roles, the ⋯ menu, Delete and Restore all defaults work in the running app.

## Out of scope

Other components.

## Comments

### 2026-11-08T21:34:23Z · Muhammad Hasham Qazi

**Review passed.** Model gpt-6-luna, effort high, one run. Commit `e1f4c43`.

* Menu is built on Radix DropdownMenu. Dialog and Sheet are built on Radix Dialog; alert dialogs use `role="alertdialog"`.
* Running-app check:
  * The Roles ⋯ menu shows Edit, Restore default (disabled when unchanged) and Delete in `danger`, on `surface-3` with `shadow-pop`.
  * "Restore all defaults?" opens over a blurred scrim, with footer actions on the right and a flat primary button.
* `npm run check`: 124 passed.
* Small follow-up for CIT-51: the alert dialog focuses its close button on open; Cancel (the least destructive choice) is the usual default.
