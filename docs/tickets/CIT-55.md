---
id: CIT-55
title: "DS · Build AppBar, AppIcon, NotebookCard, ProjectCard and EmptyState"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-54
blocked_by: []
blocks: [CIT-65]
related: []
duplicate_of: null
created: 2026-11-08T22:16:11Z
started: 2026-11-08T22:49:07Z
completed: 2026-11-08T23:04:50Z
canceled: null
updated: 2026-11-08T23:04:50Z
---

# DS · Build AppBar, AppIcon, NotebookCard, ProjectCard and EmptyState

## What to build

The Home building blocks from their existing specs in `design-system/components/` (AppBar, AppIcon, NotebookCard, ProjectCard, EmptyState), on the shadcn base (ADR 0006), shown in the gallery.

## Acceptance criteria

- [ ] Each component matches its spec and reference. Notebook icons use their Project's colour token exactly, or `project-none`.
- [ ] Each appears in the `?view=gallery` gallery with its states. Behaviour and role tests pass, and so does `npm run check`.
- [ ] Each spec's Reference gets a "Built on:" line.
- [ ] (Reviewer) Gallery screenshots at 375, 900 and 1280px.

## Comments

### 2026-11-08T23:04:49Z · Muhammad Hasham Qazi

Passed after one fix round. AppBar, AppIcon, NotebookCard, ProjectCard, EmptyState, CardGrid and Logo are built on Tailwind token classes and `@utility` layout blocks using the theme breakpoints, and are shown in the gallery.

**Fix round:**
1. Icon mapping now follows Icon.md (NotebookText, BookOpen).
2. ProjectCard's `white` classes (which generated nothing) became `on-saturated`.
3. Loose CSS classes became `@utility` blocks; hard-coded 640/1024 media queries became the `compact`/`medium` breakpoints.
4. The compact app bar search now fills the row.

**My changes:** AppBar.md compact breakpoint corrected to 600px; `card-min` and `appbar-blur` added to the token docs.

`npm run check`: 22 files, 131 tests pass. Gallery screenshots at 375, 900 and 1280px look right.

Model: gpt-6-luna, effort high (1 resume fix round). Commit: be17d80.
