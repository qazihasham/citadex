---
id: CIT-96
title: "M1.5 · Source tags: apply, filter, manage in Settings"
status: Backlog
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-87, CIT-91]
blocks: [CIT-100, CIT-101]
related: []
duplicate_of: null
created: 2026-11-08T23:33:54Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:33:54Z
---

# M1.5 · Source tags: apply, filter, manage in Settings

## What to build

A Tags module with two separate vocabularies, Source tags and Notebook tags. This ticket covers Source tags:

* **Applying:** with the TagPicker, from a LibraryRow's menu and from a Notebook's SourceRow menu (Notebook-only Sources too).
* **Display:** neutral Tags on LibraryRows.
* **Filtering:** single-tag filter Chips in the Library view, alongside "In no Notebook".
* **Searching:** Library search also matches tags.
* **Managing:** Settings gets a **Tags** section with a Source tags list, where you can rename and delete. Delete first says how many Sources use the tag.

## Acceptance criteria

- [ ] Tags module tests:
  * Create, apply, remove, rename, delete with usage count.
  * Source and Notebook vocabularies kept apart.
  * The filter query.
- [ ] Screen tests: TagPicker from both menus, the filter chip, Settings rename and delete. `npm run check` passes.

## Comments

None.
