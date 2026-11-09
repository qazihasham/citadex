---
id: CIT-73
title: "M1 · Source titles (rename and fallbacks), Search your Library, Remove from Notebook"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-71]
blocks: [CIT-80, CIT-91]
related: [CIT-72]
duplicate_of: null
created: 2026-11-08T22:17:47Z
started: 2026-11-09T08:37:55Z
completed: 2026-11-09T09:07:42Z
canceled: null
updated: 2026-11-09T09:07:43Z
---

# M1 · Source titles (rename and fallbacks), Search your Library, Remove from Notebook

## What to build

* **Source titles** follow the glossary order without the AI step (that's a separate ticket): the user's own title, then the parser's title, then the file's properties, then the filename. "Rename" sits in the SourceRow's ⋯ menu.
* **"Search your Library"** in the Sources panel finds Library Sources by title and adds them to this Notebook. Notebook-only Sources never appear in it.
* **"Remove from Notebook"** takes a Source out; it stays in the Library.

## Acceptance criteria

- [ ] Library tests cover the title order and rename, search scoping, and remove.
- [ ] Screen tests cover each action, and `npm run check` passes.

## Comments

### 2026-11-09T09:07:42Z · Muhammad Hasham Qazi

**Review: passed.** Model: gpt-6-luna, effort high (one main run plus four small `--ephemeral` fixes).

Logic matches the ticket:
- **Titles:** user title, then parser title, then file properties, then filename. Clearing the user title falls back down that order.
- **Search your Library:** case-insensitive word-prefix search on titles. It excludes Sources already in this Notebook, and has a named hook for CIT-72's `notebook_only` flag.
- **Add:** an added Source starts ticked in every Chat and counts as activity.
- **Remove from Notebook:** clears that Notebook's Chat selections only. The Library and other Notebooks are untouched.

Problems found in the live app and fixed:
1. The Search dialog put focus on Close. Fix: Dialog now focuses a `data-autofocus` control. The first attempt used `[autofocus]`, which React never renders; I checked it live.
2. SearchField was narrower than the Dialog. It now fills the width.
3. Chromium's native search ✕ showed beside SearchField's own clear button. It is now hidden.
4. The focus ring was clipped at the top of the Sheet body. Fix: `pt-1`. An earlier fix used `pt-6`, which widened every Sheet's title gap.

Spec changes:
- SourceRow spec: added the `actions` (⋯ Menu) slot.
- Dialog spec: added the `data-autofocus` marker.
- SearchField spec: native props pass through.

Checks: `npm run check` passes (467 tests).

Screenshots:
- `C:\Citadex\spike-work\screens\library-search-1280-cit73.png`
- `C:\Citadex\spike-work\screens\library-search-375-cit73.png`
- `C:\Citadex\spike-work\screens\sourcerow-menu-cit73.png`

Commit: 00bbf05
