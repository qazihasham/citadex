---
id: CIT-72
title: "M1 · Notebook-only Sources: keep in this Notebook only, missing and changed files, Add to Library"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-54
blocked_by: [CIT-71]
blocks: [CIT-76, CIT-94]
related: [CIT-73, CIT-113]
duplicate_of: null
created: 2026-11-08T22:17:45Z
started: 2026-11-09T09:07:55Z
completed: 2026-11-09T09:53:57Z
canceled: null
updated: 2026-11-09T10:52:39Z
---

# M1 · Notebook-only Sources: keep in this Notebook only, missing and changed files, Add to Library

## What to build

The Add sources Sheet gets "Keep in this Notebook only (don't add to the Library)", off by default. A Notebook-only Source (glossary):

* **Storage and visibility:** read from its own path, never copied, indexed for its Notebook only, and invisible to Library search and other Notebooks. It's shown with a "Not in Library" mark.
* **Fingerprint:** its size, modified time and content hash are saved. If the identical file is already in the Library, the Library Source is used instead.
* **Changes on disk:** when the Notebook opens, a changed file shows "Changed on disk" with "Re-read".
* **Missing file:** chat keeps its saved passages, but anything that needs the file stops with a notification, "Can't find <file> at <path>", offering "Locate file…" and "Remove from Notebook".
* **Add to Library:** copies the file in and clears the flag, or joins an identical Library Source by hash, keeping the reading already done.
* **Notebook deleted for good:** its Notebook-only Sources go with it. The file on disk is never touched.

## Acceptance criteria

- [ ] Library tests cover every rule above, against real temporary files.
- [ ] Screen tests cover the checkbox, the mark, the badge, Re-read and the notification actions. `npm run check` passes.

## Comments

### 2026-11-09T09:53:56Z · Muhammad Hasham Qazi

**Review: passed after one fix round.** Model: gpt-6-luna, effort high (one run plus one resume).

Problems sent back:
1. **Migration guard off by one.** The `sources` table rebuild ran with foreign keys ON. Its `DROP TABLE` cascaded and wiped every `notebook_sources`, `passages` and `chat_sources` row in the dev database: 12 to 0, 539 to 0, 47 to 0. I restored it from the backup I took first.
   - The guard is now fixed.
   - A new test replays migration 14 with linked rows.
   - Rerunning the fixed migration on the restored database kept every row.
2. **Add to Library** (joining by hash) left `answer_citations` pointing at the deleted Source. They are now repointed.
3. **Change detection.** It now checks size and mtime first and hashes only if those changed; a same-hash file is not "changed". The check runs when the Notebook's Sources are listed, not on every `get()`.
4. **Missing file.** It is now separate from changed: no Badge, the meta line says "File not found", and the ⋯ menu offers "Locate file…".
5. **SourceRow layout.** The name shrank to zero width with menu, mark and Badge all showing. The Badge now starts the meta line, and I updated the SourceRow spec to match.
6. **Viewer fallback.** It showed a raw id; it now shows the Source's title or filename. I also removed a stale comment and a no-op pragma.

**Live check** (dev app, using copies of the owner's PDFs in `C:\Citadex\spike-work\nbonly\`, never the originals):
- An identical file was reused from the Library.
- A new file was read in place, with the mark.
- Touching the file showed no Badge.
- After renaming the file: "File not found" in the row, Locate file… in the menu, and the viewer showed "Can't find paper-02.pdf at …" with Locate file… and Remove from Notebook.
- After changing the content: the Changed on disk Badge appeared, and Re-read cleared it, replacing the passages rather than adding to them.

Screenshots: `C:\Citadex\spike-work\screens\notebook-only-*-cit72.png`.

`npm run check`: 485 tests pass.

Commit: a20e449
