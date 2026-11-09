---
id: CIT-56
title: "DS · ColorPicker for Project colours"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-67]
related: []
duplicate_of: null
created: 2026-11-08T22:16:12Z
started: 2026-11-08T23:05:11Z
completed: 2026-11-08T23:14:01Z
canceled: null
updated: 2026-11-08T23:14:01Z
---

# DS · ColorPicker for Project colours

## What to build

A small colour circle that previews the chosen Project colour. Clicking it opens a popover with every Project colour token, and the owner picks one (decided 2026-11-09). Claude writes `design-system/components/ColorPicker.md` (emil-design-eng) before this is delegated.

## Acceptance criteria

- [ ] Matches the ColorPicker spec: shadcn Popover, swatches of the 10 Project colours with names as accessible labels, selected state shown by shape as well as colour, and keyboard navigation.
- [ ] Shown in the gallery. Behaviour tests pass, and so does `npm run check`.

## Comments

### 2026-11-08T23:13:31Z · Muhammad Hasham Qazi

Passed after one fix round. ColorPicker is built on shadcn Popover. It offers the ten Project hues as a radiogroup with names as labels and Tooltips. The selected hue shows a check and an ink ring. Keyboard: open on the selected swatch, arrows wrap, Home/End, Esc returns focus.

**Fix round:**
1. Removed the stray `cn` dependency added by the shadcn CLI.
2. One Escape now closes the picker. Before, the focused swatch's Tooltip took the first Escape, a real bug.
3. Added arrow-wrap and Home/End tests.
4. Reused the existing keyframes.

`npm run check`: 23 files, 138 tests pass. Screenshot of the open picker in the gallery matches the spec.

Model: gpt-6-luna, effort high (1 resume fix round). Commit in the next comment.

### 2026-11-08T23:14:01Z · Muhammad Hasham Qazi

Commit: 0ea67aa.
