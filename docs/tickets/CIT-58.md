---
id: CIT-58
title: "DS · ResizableSplit and Composer"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-75]
related: []
duplicate_of: null
created: 2026-11-08T22:16:14Z
started: 2026-11-09T00:27:37Z
completed: 2026-11-09T00:51:04Z
canceled: null
updated: 2026-11-09T00:51:05Z
---

# DS · ResizableSplit and Composer

## What to build

* **ResizableSplit:** a vertical split inside a Panel, so Sources and Chats can be resized against each other. Built on shadcn Resizable; keyboard-resizable, and the size is remembered. Claude writes its spec first.
* **Composer:** from its existing spec. It's the question box at the bottom of a Chat, showing the selected-Source count.

## Acceptance criteria

- [ ] Both match their specs and appear in the gallery.
- [ ] Behaviour tests pass (keyboard resize, sending a question), and so does `npm run check`.

## Comments

### 2026-11-09T00:51:04Z · Muhammad Hasham Qazi

Review: passed, committed 656bcbf (gpt-6-luna, effort high, two fix rounds).

**Fix round 1**
1. The keyboard test failed.
2. A stray `cn` dependency was added, and versions weren't pinned exactly.
3. One Tailwind class used an arbitrary value.
4. Both sections were rendered twice.

**Fix round 2**
- In the live gallery both sections were 0px tall, so the split couldn't be seen or used.
- Fixed: Panel is now a full-height flex column, and Panel.md is updated to match.

**Checked in the live app**
- Sections are 155 / 127 px.
- ArrowDown moves the split 55 → 60.
- Enter restores 55.

`npm run check`: 156 tests pass.
