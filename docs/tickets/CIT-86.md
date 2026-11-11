---
id: CIT-86
title: "M1.5 · Spec: Library and organising (Library view, tags, BibTeX, duplicates, Notes, Enrichment)"
status: Done
labels: [Feature, data, pipeline, ui]
milestone: M1.5
parent: null
blocked_by: []
blocks: []
related: [CIT-13, CIT-24, CIT-54]
duplicate_of: null
created: 2026-11-08T23:31:57Z
started: null
completed: 2026-11-11T20:00:00Z
canceled: null
updated: 2026-11-11T20:00:00Z
---

# M1.5 · Spec: Library and organising (Library view, tags, BibTeX, duplicates, Notes, Enrichment)

Spec from the grilling session of 2026-11-09. Terms are defined in `docs/GLOSSARY.md`; product rules are in `docs/VISION.md`, `docs/GROUNDING.md` and `docs/ROADMAP.md` (M1.5). It builds on the M1 core spec, CIT-54. This spec is split into tickets; it isn't implemented as one.

## Problem Statement

After M1 I can import papers into a Notebook and chat with them, but my Library is invisible and hard to manage:

* I can't see everything I've imported in one place, reuse a paper across Notebooks easily, or clean out papers I no longer need.
* Papers have no authors, years or DOIs, so I can't export references for my thesis, or bring in the BibTeX I already keep in Zotero or Overleaf.
* The same paper can sneak in twice, as a preprint and as the published version.
* I can't label papers or Notebooks by subject or kind.
* I can't keep my own notes, or save a good answer to come back to.
* Equations, tables and figures in my PDFs are mostly lost: an answer can't draw on a table row, and I can't see a paper's figures.

## Solution

**Library tab.** Home gets a **Notebooks | Library** tab. The Library view lists every Library Source with its title, authors and year, Source tags, how many Notebooks use it, and when it was added. I can:

* sort it and search it (title, authors, year, venue, DOI, tag);
* filter it by one tag or "In no Notebook";
* open, rename, edit Bibliographic details, tag, Copy to Notebook or Delete from Library, one Source at a time or several at once.

**Inside a Notebook.** A Source's menu offers:

* Copy to Notebook…, Move to Notebook…, Remove from Notebook and Delete from Library;
* for a Notebook-only Source, Copy and Move first offer to add it to the Library.

**Tags.** I tag Sources and Notebooks with my own words, filter by one tag at a time, and manage tags in Settings.

**Bibliographic details.** They fill themselves in offline, only from what's on the paper's first two pages, and never guessed. I can edit them, import a `.bib` file to fill them in or bring in the files it points to, and export BibTeX with stable Citation keys.

**Possible duplicates.** These are flagged, and I choose Keep both or Replace.

**Notes.** A fast Notes editor saves as I type, takes Markdown shortcuts, and can sit beside the Chat on a wide screen. I can save any answer to a Note, with its citations still live, and turn a Note into a Source.

**Enrichment.** Behind the scenes, each PDF is enriched after it's Ready: equations as LaTeX, tables row by row, and figures with descriptions. A Figures tab in the Source viewer shows the Figure catalogue.

## User Stories

**Library view**

 1. As the owner, I want a Library tab on Home's app bar beside Notebooks, so that my whole collection is one click away.
 2. As the owner, I want the Library view to list every Library Source (never Notebook-only ones), so that I see exactly what's in my Library.
 3. As the owner, I want each row to show the Source title, first authors and year, Source tags, "Used in N Notebooks" and the date added, so that I recognise papers at a glance.
 4. As the owner, I want to sort by title, year or date added, so that I can browse my way.
 5. As the owner, I want to search by title, authors, year, venue, DOI and tag, so that I can find a paper fast.
 6. As the owner, I want a single-tag filter chip row and an "In no Notebook" chip, so that I can narrow the list or find orphans.
 7. As the owner, I want each row's ⋯ menu to offer Open, Rename, Edit details, Tags, Copy to Notebook… and Delete from Library, so that I manage Sources where I see them.
 8. As the owner, I want to tick several rows and Copy to Notebook, tag, or Delete from Library in one go, so that bulk housekeeping is quick.
 9. As the owner, I want Open to show the Source viewer full-screen with Back, so that I can read a paper without opening a Notebook.
10. As the owner, I want a Source made from a Note to appear in the Library view marked "Your note", so that I can tell it from papers.

**Copy, Move, Remove and Delete**

11. As the owner, I want Copy to Notebook… to let me pick one or more Notebooks, so that one paper serves several pieces of work without duplication.
12. As the owner, I want Move to Notebook… in a Notebook's Source menu, so that I can reorganise a paper into the right Notebook.
13. As the owner, I want a copied or moved Source to start ticked in every selection of the destination Notebook, so that it's used straight away.
14. As the owner, I want Copy and Move on a Notebook-only Source to stay clickable but first ask to add it to the Library, then finish what I asked, so that the rule "outside the Library means one Notebook" holds without dead ends.
15. As the owner, I want both Remove from Notebook and Delete from Library in a Notebook's Source menu, so that I can choose either without going to the Library view.
16. As the owner, I want Delete from Library to show one dialog: "used in N Notebooks", a small muted list of which (up to five, then "and N more"), a red "Delete from Library" and Cancel, so that I confirm knowingly in one step.
17. As the owner, I want a deleted Source restored from Trash to return to every Notebook that still exists, with its ticks as before, so that undo is complete.
18. As the owner, I want the Library copy on D: purged after 30 days and my original file elsewhere never touched, so that Trash is safe.
19. As the owner, I want old answers citing a deleted Source to keep showing their stored quotes, so that past Chats stay readable.
20. As the owner, I want removing a Notebook-only Source to send it to Trash, restorable for 30 days, with my file untouched, so that a mistaken Remove can be undone.
21. As the owner, I want a pop-up after Remove from Notebook or Move leaves a Library Source in no Notebook, offering Keep in Library (default) or Move to Trash, with "Don't ask again" linked to a Settings switch, so that orphans don't pile up silently.
22. As the owner, I want no such pop-up when I delete a Notebook, so that the Notebook stays fully restorable.

**Tags**

23. As the owner, I want to tag Sources (HCI, AI, CG…) from the Library view and from a Source's menu in a Notebook, so that I can group papers by subject.
24. As the owner, I want to tag Notebooks (Research, Industry, Personal…) from a Notebook card's menu and the Notebook header, so that I can group my work by kind.
25. As the owner, I want one TagPicker: type to filter, tick existing tags, Enter to create a new one, so that tagging is fast.
26. As the owner, I want tags shown as plain neutral labels with no colour, so that they read as my words, not app states.
27. As the owner, I want Notebook-only Sources to carry Source tags too, so that tagging works everywhere.
28. As the owner, I want single-tag filter chips on Home (Notebook tags) and in the Library view (Source tags), so that tags are useful now.
29. As the owner, I want a Tags section in Settings with Source tags and Notebook tags lists, where I can rename and delete tags, so that I can tidy my vocabulary.
30. As the owner, I want deleting a tag to tell me how many items use it before it's removed from them, so that I don't lose labels by accident.

**Bibliographic details and BibTeX**

31. As the owner, I want each Source to carry type, authors, year, venue, volume, issue, pages, DOI, URL and Citation key, so that I can cite it.
32. As the owner, I want those details filled offline in this order: my edit, a BibTeX import, the PDF's own metadata, then an AI read of the first two pages, so that the best evidence wins.
33. As the owner, I want every filled detail to appear word for word on the first two pages (except my edits and BibTeX imports), so that nothing is guessed.
34. As the owner, I want DOCX, PPTX and XLSX Sources to start as type "other" with nothing filled in, editable, so that non-papers aren't mislabelled.
35. As the owner, I want a Details sheet to view and edit all fields, so that I can fix mistakes.
36. As the owner, I want my edits never overwritten by later automatic steps or imports, so that my corrections stick.
37. As the owner, I want to import a `.bib` file and have each entry matched to an existing Source (DOI, then title plus year) to fill its details, so that my reference manager's data is reused.
38. As the owner, I want entries whose `file` field points at an existing PDF imported through the normal import, so that I can bring in a whole Zotero export.
39. As the owner, I want a report listing entries skipped ("No file and no matching Source"), so that I know what didn't come in.
40. As the owner, I want to export BibTeX for the ticked Library rows, for a Notebook's Sources, or for the whole Library, as one UTF-8 `.bib` file, so that I can cite from my thesis.
41. As the owner, I want Citation keys like `ferrara2024large`, made once and kept stable (`a`, `b` for clashes) and editable, so that my LaTeX never breaks.
42. As the owner, I want no `file` field in exported entries by default, so that exports don't leak my folder layout.

**Possible duplicates**

43. As the owner, I want a Source flagged as a Possible duplicate when another has the same DOI, or the same title, first author and year, so that preprints and published versions don't double up.
44. As the owner, I want the check run at import, when details fill in automatically, and when I edit them, so that late-found DOIs still catch duplicates.
45. As the owner, I want the newer Source to show a "Possible duplicate" Badge that opens a side-by-side comparison of titles, details and Notebooks, so that I can decide.
46. As the owner, I want Keep both to dismiss the flag for that pair for good, so that I'm not asked again.
47. As the owner, I want Replace to make the newer Source take over every Notebook that used the older one and send the older to Trash, with old answers keeping their stored quotes, so that I keep one clean copy.

**Notes**

48. As the owner, I want "Add note" in the Studio to make a blank Note in the Artifacts list, so that I can write my own thoughts.
49. As the owner, I want a Note to open instantly in the centre view with a rich-text editor stored as Markdown, so that it's quick and portable.
50. As the owner, I want Markdown shortcuts (`# `, `- `, `1. `, `> `, `**bold**`), Ctrl+B, Ctrl+I, Ctrl+K and a small toolbar over selected text, so that writing is fast.
51. As the owner, I want it to save half a second after I stop typing, with a quiet "Saved", so that I never lose work and never press Save.
52. As the owner, I want a Note beside the open Chat in two columns on screens 1280px or wider (replacing it with Back on narrower screens), so that I can keep asking while I write.
53. As the owner, I want "Save to note" on a Chat answer to create a new Note titled with the question, with its citation chips still live, so that good answers are kept.
54. As the owner, I want Save to note to let me append to an existing Note instead, so that I can build up one Note.
55. As the owner, I want Notes not re-verified after I edit them, with chips staying where they were, so that my own writing is mine.
56. As the owner, I want "Turn into a Source" to copy a Note into the Library as a Source, changing only when I choose Update Source, so that I can ground answers in my own writing.
57. As the owner, I want a Note-Source cited as "Your note" in chips, hover cards and verification reports, with its own chips replaced by plain references at its end, so that earlier AI answers can't pass as evidence.
58. As the owner, I want to delete a Note to Trash, so that it's recoverable.

**Enrichment and figures**

59. As the owner, I want a PDF Source usable as soon as it's Ready, with Enrichment (equations as LaTeX, table structure, figures with descriptions) running afterwards in the background, so that import stays fast.
60. As the owner, I want an Enriching PDF to show "Enriching · figures 3 of 12" with a small spinner at the row's end and a tooltip saying it's usable now, in Notebooks and the Library view, so that I know what's happening.
61. As the owner, I want Enrichment to run only when nothing else waits, pause for any Chat question or podcast step, and resume after a restart, so that it never slows me down.
62. As the owner, I want all waiting figures described in one batch so the LLM loads once, so that Enrichment wastes no time.
63. As the owner, I want a Settings switch "Enrich new Sources automatically" (on), and "Enrich now" in a Source's menu when it's off, so that I control heavy work.
64. As the owner, I want table rows indexed with their header repeated, so that an answer can cite one row.
65. As the owner, I want equations stored as LaTeX and shown rendered (KaTeX) in the Source text view and hover cards, with cited quotes allowed to include an equation, so that maths stays readable.
66. As the owner, I want Figure descriptions to help find figures and passages but never be a citation's quote, so that grounding stays on the paper's own words.
67. As the owner, I want the figure image shown in a citation's hover card when the cited caption belongs to a figure, so that I see what's referred to.
68. As the owner, I want a Figures tab in the Source viewer: a grid of figures with captions, where clicking one opens its page, and "Finding figures…" until Enrichment is done, so that I can browse a paper's figures.
69. As the owner, I want each figure kept at full resolution with page, position, caption and description (the Figure catalogue), so that M2's slides and videos can reuse it.

## Implementation Decisions

**Architecture (respecting ADRs 0001 to 0006 and the M1 modules)**

* One Library, Notebooks reference Sources (ADR 0001). Notebook-only Sources stay owned by exactly one Notebook. Copying or moving one goes through Add to Library first, which the M1 Library module already provides.
* Engines stay out of process (ADR 0004). Enrichment runs as a new low-priority job type on the M1 Jobs queue and engine scheduler (ADR 0002). Docling enrichment (formula and table models) runs in the CPU sidecar. Figure descriptions use the chosen LLM with its vision projector (MODELS.md, LLM slot), batched per scheduler slot.
* The database (ADR 0005) gains:
  * Source tags and Notebook tags with their links;
  * Bibliographic detail columns on Sources, with a per-field origin (user, bibtex, pdf-metadata, ai) so user edits are never overwritten;
  * a unique Citation key per Source;
  * Possible-duplicate pairs with their decision;
  * Note content (Markdown) on Note Artifacts, and the Note → Source link with the snapshot that Update Source refreshes;
  * figures (Source, page, box, caption, description, image path);
  * an Enrichment state per Source;
  * a passage kind (text, table row, equation, caption) with a flag marking Figure descriptions as not quotable.
* Trash covers Library Sources and Notebook-only Sources. Restore re-links a Source to every Notebook that still exists, keeping its selection ticks. Purge deletes the Library copy on D:, never a file outside the Library.

**Deep modules (main process), reached only through the typed IPC bridge**

* **Library (extended):**
  * the Library listing (sort, search over title, authors, year, venue, DOI and tag, the tag and "In no Notebook" filters);
  * Copy to Notebook and Move to Notebook, including the add-to-Library-first path for Notebook-only Sources;
  * Delete from Library (with its "used in" list) and restore;
  * the orphan check after Remove and Move, plus its "ask" setting.
* **Tags:** create, rename, delete with usage count, apply to and remove from Sources or Notebooks, and list for filters. Source tags and Notebook tags are two separate vocabularies.
* **Bibliography:**
  * detail resolution in the glossary order, with the word-for-word check against the first two pages (shared with titles);
  * PDF metadata reading;
  * the AI extraction step (LLM through the scheduler);
  * Citation key generation, stable and unique;
  * BibTeX import (match by DOI, then normalised title plus year; import `file` PDFs; skipped report) and export (selection, Notebook, Library; UTF-8; no `file` field), parsing with `@retorquere/bibtex-parser` (ISC).
* **Duplicates:** detect by DOI or normalised title plus first author plus year, at import and on any details change. Store pairs, apply Keep both or Replace (re-point Notebook links and selections, Trash the older Source).
* **Notes:** create, edit (Markdown in, Markdown out), append an answer (units become Markdown with citation markers that render as live chips), Turn into a Source (snapshot copied into the Library, its chips turned into a references list, Source marked as from a Note), Update Source, and delete to Trash.
* **Enrichment:**
  * queue and priority (runs only when the queue is otherwise empty, preempted by Chat and podcast stages, resumes after restart);
  * the sidecar call with formulas, tables and figures;
  * a figure-description batch on the LLM;
  * re-indexing;
  * progress events ("figures 3 of 12");
  * the auto-enrich setting and "Enrich now".
* **Index and Grounding (extended):**
  * table rows become passages with their header;
  * equations keep their LaTeX inside passages;
  * Figure descriptions are indexed for retrieval only, so Grounding refuses them as quotes, and a figure is reached through its caption passage;
  * citations to a Note-Source carry a "Your note" mark through to chips and the verification report.

**Renderer**

* **Screens:**
  * Home gains the Notebooks | Library tabs and Notebook-tag filter chips;
  * the new Library view;
  * Settings gains Tags and the Enrichment switch;
  * the Notebook gains the Note view (centre, or two columns beside the Chat at 1280px and up);
  * the Source viewer gains the Figures tab and rendered equations.
* **Dialogs and sheets:**
  * Delete from Library (one dialog: count, muted list, danger button);
  * Add to Library first;
  * Sources left in no Notebook;
  * Details sheet;
  * BibTeX import report;
  * Possible duplicate comparison;
  * tag delete confirmation.
* **Notes editor:** TipTap 3.33.0 (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/markdown`, all MIT), styled with Citadex tokens. **Equations:** KaTeX 0.19.1 (MIT), fonts shipped locally.
* **Built from the Citadex Navy design system on shadcn/ui (ADR 0006):**
  * Existing specs: Tabs, Chip, ListRow, Menu, Dialog, Sheet, TextField, Select, Badge, Tag, Checkbox, SearchField, SourceRow, Toast, EmptyState, Skeleton.
  * **Gaps to spec before their screens:**
    * LibraryRow (or a ListRow variant with a tickbox, details and "Used in N");
    * TagPicker;
    * the SourceRow Enriching state;
    * DetailsSheet fields (author list editing);
    * DuplicateCompare;
    * NoteEditor (toolbar, Saved state, citation chips inside text);
    * FigureGrid;
    * a rendered-equation style.

## Testing Decisions

* Good tests check behaviour through public interfaces (given this state and input, what does the owner get?), never internals. Engines are faked at their boundary; real engines are checked by Claude in acceptance runs.
* **Seam 1, main-process modules through their public interfaces against a real temporary database** (prior art: the M1 Workspace, Library and Jobs tests). Covers:
  * Library: listing, search, filters, Copy, Move, add-first, Delete with restore re-linking, the orphan prompt rule.
  * Tags: two vocabularies, rename, delete with count.
  * Bibliography: order of origins, word-for-word rejection, keys stable and unique, BibTeX round-trip, the import match, file-import and skip rules.
  * Duplicates: detection triggers, Keep both is permanent, Replace re-points and Trashes.
  * Notes: Markdown in and out, append, Turn into a Source snapshot and references, Update Source.
  * Enrichment: priority and preemption, resume, batch, re-index, description not quotable.
* **Seam 2, the IPC bridge contract** (prior art: the IPC tests).
* **Seam 3, screens with a fake bridge** (prior art: the Settings and M1 screen tests). Covers:
  * the Library view (sort, search, chips, multi-select bulk actions);
  * the Delete from Library dialog;
  * the add-first dialog;
  * the orphan pop-up;
  * the TagPicker;
  * the Details sheet;
  * the duplicate comparison;
  * the Note editor (shortcuts, autosave, side by side at 1280px);
  * the Enriching row state;
  * the Figures tab.

  Visual checks are reviewer screenshots at 375, 900 and 1280px, plus the owner's look check.
* **Sidecar:** enrichment output (LaTeX, table rows with headers, figure records) gets Python tests on the committed CC BY fixture pages (prior art: CIT-24's tests).
* **Grounding eval** is re-run after Enrichment lands, and must still meet the GROUNDING targets with table-row and equation passages in the index.

## Out of Scope

* Combined tag filters, search inside tags and drill-down (backlog, v2).
* Full-text search across the Library (M4 global search).
* Figure-grounded claims checked by a vision model (backlog).
* Online DOI or metadata lookup (offline rule).
* Zotero sync and thesis citation styles (backlog).
* Annotations and linked Markdown notes (M4).
* OCR.
* Copying or moving a Notebook-only Source without adding it to the Library.

## Further Notes

* **Measured inputs (**CIT-24**,** `docs/benchmarks/M0.md`**):**
  * Equation enrichment costs about 45 s per equation on this CPU (686 s for a 30-page paper with 15), which is why it runs after Ready.
  * Docling found 122 figures across 13 of the owner's PDFs.
  * Peak RAM per parse is up to 3.8 GB.
* **Depends on M1:** Library, Index, Grounding, Jobs, scheduler, the Source viewer and Trash (CIT-54 tickets), and the LLM pick (CIT-13), whose vision projector describes figures.
* **Owner decisions of 2026-11-09:** delete is one dialog; Notebook-only Sources are never copied or moved without being added to the Library first, and their Copy and Move stay clickable to offer that; Notes can sit beside the Chat on wide screens.

## Comments

### 2026-11-11T20:00:00Z · Muhammad Hasham Qazi

Closed 2026-11-11 (owner OK): spec delivered. Every M1.5 ticket is Done except CIT-108 (the owner's Zotero check, in Backlog); acceptance run CIT-109.
