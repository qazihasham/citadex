---
id: CIT-75
title: "M1 · Notebook screen and Chats: panels, resizable Sources and Chats, New chat, rename, Trash, per-Chat Source selection"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-58, CIT-69, CIT-71]
blocks: [CIT-76, CIT-78, CIT-79, CIT-93, CIT-94]
related: []
duplicate_of: null
created: 2026-11-08T22:17:49Z
started: 2026-11-09T05:22:26Z
completed: 2026-11-09T06:01:24Z
canceled: null
updated: 2026-11-09T06:01:24Z
---

# M1 · Notebook screen and Chats: panels, resizable Sources and Chats, New chat, rename, Trash, per-Chat Source selection

## What to build

The Notebook screen's layout:

* **Left Panel:** Sources on top and a Chats section below, split with ResizableSplit.
* **Centre view:** shows one thing at a time with Back. For now that's a Chat with the Composer; answers come in a later ticket.
* **Right:** an empty Studio Panel.

Chats work like this:

* **Creating:** "New chat" makes a Chat, named after its first question (shortened), and renameable.
* **Deleting:** sends a Chat to Trash, restored with its Notebook if needed.
* **Source selection:** each Chat keeps its own, as the SourceRow tickboxes, which only Ready Sources can tick. A Source newly added to the Notebook starts ticked in every Chat.
* **Empty Notebook:** the centre shows an empty Chat with a short hint.

## Acceptance criteria

- [ ] Chats and Chat Source selection tables. Tests cover selection per Chat, a new Source ticked everywhere, and Trash.
- [ ] Screen tests cover the layout, the split, New chat, rename and delete. `npm run check` passes.
- [ ] (Reviewer) Screenshots at 375, 900 and 1280px. Below 900px the panels stack (BRAND › Panels).

## Comments

### 2026-11-09T06:01:24Z · Muhammad Hasham Qazi

Review: passed after two fix rounds (gpt-6-luna, effort high).

**What's in it:** Chats and Chat Source selection tables, with the hook that ticks a new Source in every Chat. The Chat takes its first question (shortened) as its title. Rename and Trash work, including restoring a Chat together with its Notebook. Layout: a Sources/Chats Panel with ResizableSplit, the centre Chat with the Composer, and a Studio Panel.

**Fix round 1:**
1. The columns didn't fill the window height.
2. The centre column had uneven gaps on each side.
3. Panel and section headings were duplicated.
4. The empty state was clipped.
5. The "Explore Studio" button did nothing.
6. A Back arrow showed on the Chat.

**Fix round 2:** at 900px the centre was only about 230px wide. Between 900 and 1280px the Studio Panel now starts collapsed to its rail; Panel gained collapse support.

Checked in the running app at 1280, 900 and 375px. Screenshots: `C:\Citadex\spike-work\screens\notebook-*-cit75.png`.

`npm run check`: 49 files, 396 tests pass.
