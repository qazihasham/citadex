---
id: CIT-54
title: "M1 · Spec: core (Home and Trash, Setup, import, grounded Chat, Source viewer, Deep Dive job)"
status: Done
labels: [Feature, data, pipeline, ui]
milestone: M1
parent: null
blocked_by: []
blocks: []
related: [CIT-12, CIT-13, CIT-24, CIT-25, CIT-42, CIT-43, CIT-52, CIT-53, CIT-86]
duplicate_of: null
created: 2026-11-08T22:14:26Z
started: null
completed: 2026-11-11T20:00:00Z
canceled: null
updated: 2026-11-11T20:00:00Z
---

# M1 · Spec: core (Home and Trash, Setup, import, grounded Chat, Source viewer, Deep Dive job)

Spec from the grilling session of 2026-11-09. Terms are defined in `docs/GLOSSARY.md`; product rules are in `docs/VISION.md`, `docs/GROUNDING.md` and `docs/ROADMAP.md` (M1). It also uses the multi-Host spec, CIT-25. This spec is split into tickets; it isn't implemented as one.

## Problem Statement

I can't use Citadex yet. There's a Settings screen, but nowhere to keep Notebooks, no way to bring in my papers, nothing to ask questions of, and no podcast. I need one offline place where I organise Notebooks, import my papers (or point at files I don't want copied), ask questions and get answers I can trust because every claim cites the exact passage, and make a Deep Dive podcast I can check against its Sources.

## Solution

The first time it starts, Citadex walks me through a one-time Setup: storage folders, a hardware and model check, and an engine self-test. After that it opens on Home, which shows:

* my Projects;
* my Recent Notebooks;
* all my Notebooks, in a grid or a list.

I can create, rename, move and delete Notebooks and Projects. Deleted items go to a basic Trash for 30 days.

Inside a Notebook:

* **Sources panel (left):** I add PDF, DOCX, PPTX and XLSX files. Each import is copied into my Library on D:, or, if I tick a box, kept as a Notebook-only Source read from its own location. Each Source shows its progress and becomes usable as soon as it's Ready.
* **Chats (left, below Sources):** the Chat list, resizable against Sources. Each Chat keeps its own Source selection.
* **Centre:** shows one thing at a time: the open Chat, the Source viewer, or a podcast. Every answer is checked before I see it; unsupported sentences are cut, and I'm told so. Each sentence carries citation chips. Hovering a chip shows the quote; clicking opens the Source viewer at the page, with the passage highlighted.
* **Studio (right):** has one tool in M1, Deep Dive Audio. I pick a length (5, 10, 15, 20 or 30 minutes), a Line-up and the Studio's Source selection. The job runs in the background, survives restarts, and gives me audio, a transcript with citations, and a verification report.

## User Stories

**Setup**

1. As the owner, I want a one-time Setup screen on first launch, so that the app is configured before I rely on it.
2. As the owner, I want to choose the storage folder on D: (default `D:\Citadex`), so that my Sources, Artifacts and Trash live on the big drive.
3. As the owner, I want to confirm the app-data and models folder on C: (default `C:\Citadex`), so that models load fast from the NVMe.
4. As the owner, I want Setup to check my GPU, its VRAM, free disk space, and every model file against the manifest, so that I learn about problems before a job fails.
5. As the owner, I want each Setup check to show a tick or an error with a fix, so that I know what to do.
6. As the owner, I want a few-second self-test of each engine, so that I know the engines run on my machine.
7. As the owner, I want to run Setup again from Settings, so that I can recheck after moving files or updating drivers.
8. As the owner, I want Setup to point at missing models rather than download them, so that the app stays offline.

**Home, Projects and Trash**
9\. As the owner, I want the app to open on Home, so that I start from an overview of my work.
10\. As the owner, I want Projects shown first on Home, so that my groups are easy to reach.
11\. As the owner, I want a Recent Notebooks row of up to 6 Notebooks with the latest activity, so that I can jump back into current work.
12\. As the owner, I want activity to mean creating, renaming or editing a Notebook, adding a Source, or making an Artifact (not merely opening it), so that Recent reflects real work.
13\. As the owner, I want all my Notebooks shown below, in a grid or a list that's remembered, so that I can browse them my way.
14\. As the owner, I want each Notebook card to show its icon in its Project's colour, its title, its Source count and when it was last opened, so that I recognise it at a glance.
15\. As the owner, I want one primary "New notebook" button, so that starting work is obvious.
16\. As the owner, I want to rename a Notebook, so that its name stays meaningful.
17\. As the owner, I want to move a Notebook into a Project or out of one, so that I can organise my work.
18\. As the owner, I want to delete a Notebook to Trash, so that mistakes are recoverable.
19\. As the owner, I want to create a Project with a name and a colour, so that its Notebooks share a look.
20\. As the owner, I want a small colour circle in the New project dialog that previews the colour and opens a box of all available Project colours, so that I can choose one.
21\. As the owner, I want each new Project to start with the next unused colour, so that Projects look different by default.
22\. As the owner, I want to change a Project's colour and name later, so that I can fix choices.
23\. As the owner, I want to open a Project to see its Notebooks, so that I can work inside one group.
24\. As the owner, I want deleting a Project to ask whether to delete its Notebooks (to Trash) or just ungroup them, so that I never lose Notebooks by accident.
25\. As the owner, I want Notebooks without a Project to use the neutral colour, so that they never look like a Project's.
26\. As the owner, I want a Trash view from Home's app bar listing deleted Notebooks, Chats and Artifacts with their deletion date, so that I can find what I removed.
27\. As the owner, I want to restore an item, or delete it forever, and to empty the Trash, so that I control what is kept.
28\. As the owner, I want items older than 30 days purged when the app starts, so that Trash doesn't grow forever.
29\. As the owner, I want restoring a Chat or Artifact whose Notebook is also in Trash to restore the Notebook too, so that nothing comes back orphaned.
30\. As the owner, I want restoring a Notebook to bring back its Notebook-only Sources, and my own files on disk never to be deleted, so that Trash is safe.

**Import and Sources**
31\. As the owner, I want an "Add sources" button in the Sources panel that opens a sheet with a drop area and "Browse files" / "Browse folder", so that importing is easy.
32\. As the owner, I want only PDF, DOCX, PPTX and XLSX accepted, and other files listed as skipped with the reason, so that I know what happened to each file.
33\. As the owner, I want new files copied into my Library on D: in their own folder, with their original filename and never modified, so that moving or deleting my originals breaks nothing.
34\. As the owner, I want an identical file (same bytes) never to become a second Source, and to be told "Already in your Library · added to this Notebook", so that my Library stays clean.
35\. As the owner, I want a "Keep in this Notebook only (don't add to the Library)" checkbox, off by default, so that I can use a file without copying it.
36\. As the owner, I want a Notebook-only Source read from its own location, indexed for its Notebook only, and invisible to Library search and other Notebooks, so that it stays private to that Notebook.
37\. As the owner, I want chat to keep working from a Notebook-only Source's saved passages if its file is moved or deleted, so that work isn't interrupted.
38\. As the owner, I want anything that needs the missing file to stop with a notification ("Can't find <file> at <path>") offering "Locate file…" and "Remove from Notebook", so that I can fix it.
39\. As the owner, I want a "Changed on disk" badge and a "Re-read" action when a Notebook-only Source's file changes, so that I decide when to update it.
40\. As the owner, I want "Add to Library" on a Notebook-only Source, so that I can later make it a normal Source, keeping its reading, or joining the identical Library Source.
41\. As the owner, I want a Notebook-only import of a file already in my Library to use the Library Source instead, so that there are no duplicates.
42\. As the owner, I want "Search your Library" in the Sources panel to add Sources I already imported, so that a paper is reused across Notebooks.
43\. As the owner, I want each Source to show Queued → Reading → Indexing → Ready, or Failed with the reason and Retry, so that I can see progress per file.
44\. As the owner, I want a Source usable in Chat as soon as it's Ready, with its tickbox disabled until then ("Still indexing"), so that I can start early.
45\. As the owner, I want chat usable within 10 minutes of importing up to 30 Sources, so that the import doesn't block my day.
46\. As the owner, I want each Source shown by its Source title, in the order set in the glossary, so that papers have their real titles, not filenames.
47\. As the owner, I want to rename a Source title, so that I can fix a wrong one.
48\. As the owner, I want to remove a Source from a Notebook while it stays in the Library, so that removing isn't deleting.

**Chats and grounded answers**
49\. As the owner, I want a Chats section under Sources with "New chat", resizable against the Sources section, so that I can manage many Chats.
50\. As the owner, I want each Chat to keep its own Source selection, so that different questions can use different papers.
51\. As the owner, I want a Chat named after its first question (shortened) and renameable, so that I can find it later.
52\. As the owner, I want to delete a Chat to Trash, so that it's recoverable.
53\. As the owner, I want my answer shown only after it's checked, with visible steps ("Finding passages → Writing → Checking N claims"), so that I never read an unchecked claim.
54\. As the owner, I want every factual sentence to carry numbered citation chips, so that I can trace each claim.
55\. As the owner, I want unsupported sentences cut, with a small expandable note ("2 sentences removed: not supported by your Sources"), so that I know something was dropped.
56\. As the owner, I want my question to wait with the message "Waiting for the podcast to finish its current step" while a job holds the GPU, then answer, so that chat and jobs never fight over VRAM.
57\. As the owner, I want a new Notebook's centre to show an empty Chat with a short hint, so that I know how to begin.

**Citations and the Source viewer**
58\. As the owner, I want hovering a citation chip to show the quote, Source title and page, so that I can check it without leaving the Chat.
59\. As the owner, I want clicking a chip to open the Source viewer in the centre at the right page with the passage highlighted, and Back to return, so that verifying is one click.
60\. As the owner, I want PDFs shown as real pages and DOCX/PPTX/XLSX shown as their extracted text headed by page, slide or sheet, so that every Source type can be checked.
61\. As the owner, I want a citation to a Source whose file has changed or gone to still show its stored quote, so that old answers stay readable.

**Studio and the Deep Dive podcast**
62\. As the owner, I want the Studio to show only Deep Dive Audio in M1, so that there are no dead tools.
63\. As the owner, I want to choose 5, 10, 15, 20 or 30 minutes (default 10), so that the episode fits my time.
64\. As the owner, I want to choose the Line-up and the Studio's Source selection before generating, so that the podcast covers what I want (CIT-42).
65\. As the owner, I want one click to produce the final podcast with no draft step, so that making one is effortless.
66\. As the owner, I want the job's row in Outputs to show its current step ("Writing script · 2 of 6"), a progress bar and Cancel, so that I can follow it.
67\. As the owner, I want jobs queued one at a time, so that the GPU is never overloaded.
68\. As the owner, I want a job to continue from its last finished step after a restart or crash, so that long jobs aren't lost.
69\. As the owner, I want a Windows notification when a podcast is done, so that I can work elsewhere.
70\. As the owner, I want the podcast to open in the centre with a player, the transcript with Host names and citation chips, and the verification report, so that I can listen and check.
71\. As the owner, I want the verification report to show counts and list every repaired or cut unit, so that I can see the grounding work.
72\. As the owner, I want a 15-minute episode to finish within the time target agreed in M0, so that the feature is practical.
73\. As the owner, I want peak VRAM to stay within the rule through a full import and podcast run, so that my PC stays usable.

**Grounding eval**
74\. As the developer, I want one command that runs the grounding eval (golden set and seeded errors) and reports against the targets, so that grounding quality is measured, not assumed.

## Implementation Decisions

**Architecture and data (respecting ADRs 0001 to 0006)**

* One Library: a Source is held once, and Notebooks reference Sources (ADR 0001). A Notebook-only Source is a Source row owned by exactly one Notebook, with a flag, its external path, and a file fingerprint (size, modified time, content hash). It's excluded from Library search and from any other Notebook. "Add to Library" copies the file in and clears the flag, or merges it into an identical Library Source by hash.
* Storage (ADR 0003): Library files and Artifacts sit under the storage root on D:, with one folder per Source holding the untouched original filename. The database, search index and models sit on C:. Setup stores the chosen paths as settings.
* The database (ADR 0005, `node:sqlite`) gains tables for Projects, Notebooks, Notebook–Source links, Sources, passages, Chats, messages with units and citations, Artifacts, jobs and job stages, and Trash state (a deleted-at timestamp on each trashable row). Recent activity is a last-activity timestamp on Notebooks, set by the actions listed in the glossary.
* Search store: SQLite FTS5 plus `sqlite-vec` embeddings over passages (hybrid). Each passage keeps its Source, location (page, slide or sheet; DOCX has none) and exact text. The embedding model comes from M0 (CIT-12).
* Engines stay out of process (ADR 0004): `llama-server` (LLM and embeddings), `audiocpp_cli` (VibeVoice) and the Docling sidecar (CPU). A single **engine scheduler** in the main process owns the GPU (ADR 0002). Only one heavy model is loaded at a time. Jobs run stage by stage, writing each stage's output to disk. A chat request waits for the current stage to end, runs, then lets the job continue.

**Deep modules (main process), each with a small interface the renderer reaches only through the typed IPC bridge**

* **Setup:** path settings; checks for GPU, VRAM, free disk and the model manifest; engine self-tests. Returns a list of checks, each with a status and a fix. Can be re-run.
* **Workspace:** Projects, Notebooks, Recent Notebooks, Trash (delete, restore with parent, delete forever, empty, purge after 30 days), and colour assignment (next unused Project colour).
* **Library:** import (type filter, copy-in, dedupe by SHA-256, Notebook-only intake, path and fingerprint checks), Source states, Source title resolution (the order in the glossary), rename, remove from Notebook, Add to Library, Search your Library.
* **Index:** parsing through the sidecar, cutting text into passages with locations, embedding, hybrid retrieval scoped to a set of Source ids. Notebook-only passages are scoped to their Notebook.
* **Grounding:** the unit model (factual or connective), the deterministic check, the fresh-context semantic check, repair at most twice from quoted evidence, cut, and the verification report. Chat and the podcast job both use it, and so does the eval command.
* **Chat:** Chats, per-Chat Source selection, the answer pipeline (retrieve, draft with citations, Grounding), progress events for the renderer, and the stored answer with its units and citations.
* **Jobs:** a durable queue, stages with persisted outputs, resume after restart, cancel, progress events, and a completion notification. The Deep Dive job's stages are retrieve and build the claim ledger, write the script (Line-up snapshot: names and Role instructions, CIT-43), Grounding on script lines, voice with VibeVoice (Host N = `Speaker N`, Voices' clips in Host order, using the settings and model chosen in M0: CIT-52, CIT-53), then assemble the audio and transcript.
* **Titles:** after a batch finishes reading, one short LLM step reads the first two pages and proposes a title. It's kept only if it appears there word for word. Then come the parser's title, the file's properties and the filename.
* Quote matching (citations, title check, highlight) tolerates whitespace and line-break hyphens. pdfium writes U+FFFE at line-break hyphens (`fixtures/golden/README.md`).

**Renderer**

* **Screens:** Setup, Home, Project, Trash, Notebook (Sources and Chats panel with a resizable split, centre view, Studio panel), the Add sources Sheet, the Deep Dive Sheet, and the Settings screen (exists).
* **The Notebook centre view shows exactly one of:** Chat, Source viewer or Artifact, with Back.
* **Source viewer:** PDF pages rendered with pdf.js (Apache-2.0) and the cited quote highlighted. DOCX, PPTX and XLSX are shown as extracted text with location headings.
* **Built from the Citadex Navy design system on shadcn/ui (ADR 0006).**
  * Existing specs: AppBar, ProjectCard, NotebookCard, AppIcon, EmptyState, Chip, Panel, PanelSection, SourceRow, Checkbox, Dropzone, Progress, Composer, StudioTile, OutputRow, OptionCards, SegmentedControl, Select, Sheet, Dialog, Menu, Toast, Badge, Alert, SearchField, Tabs, ListRow, HostRow.
  * **Gaps to spec before their screens:** ColorPicker (swatch plus popover of Project colours), ResizableSplit, ChatMessage (steps state, units, removed-sentences note), CitationChip with HoverCard, SourceViewer, PodcastPlayer with TranscriptLine, VerificationReport, and SetupCheck rows.

## Testing Decisions

* Good tests check behaviour through a public interface (given this state and input, what does the owner get?), never internals. Engines are faked at their boundary; real engines are checked by Claude in acceptance runs.
* **Seam 1, main-process modules through their public interfaces against a real temporary database** (prior art: the Line-up and database tests in the app). Covers:
  * Workspace: Recent ordering, Trash restore with parent, purge, the Project delete choice.
  * Library: dedupe, Notebook-only rules, missing and changed files, Add to Library, title order.
  * Index: locations, scoping.
  * Grounding: each check, repair limit, cut, report.
  * Chat: steps, cut note, waiting on the scheduler.
  * Jobs: stage persistence, resume, cancel, queue.
* **Seam 2, the IPC bridge contract** (prior art: the IPC tests).
* **Seam 3, screens with a fake bridge** (prior art: the Settings screen tests). Covers Home sections, the Project delete choice, the colour picker, import states and skipped files, the Notebook-only checkbox, the Chat steps and cut note, citation hover and click to the viewer, the Deep Dive Sheet and Outputs progress. Visual checks are reviewer screenshots at 375, 900 and 1280px, plus the owner's look check.
* **Engine adapters** (argument builders, response parsing) get unit tests like the spike tests. Real runs are acceptance checks.
* **Grounding eval:** one command over `fixtures/golden/` (true claims) and the seeded-error suite (at least 50 corrupted units). Results go to `docs/benchmarks/grounding.md` against the GROUNDING targets.

## Out of Scope

The Library view, Copy or Move to Notebook, Source tags, Notebook tags, bibliographic details, BibTeX and duplicate flags (M1.5). Deleting Library Sources to Trash (M1.5). Notes. Other Studio tools and podcast formats. Pause-and-ask. A Notebook summary with suggested questions (backlog). Drag and drop on Home. Model downloads (M4). OCR. Web or other Source types.

## Further Notes

* **Blocked by M0 picks:** the LLM (CIT-13), the embedding model (CIT-12), parsing timings (CIT-24), and the podcast voice model and settings (CIT-52, CIT-53). UI and data tickets can start now; pipeline tickets wait for those picks.
* **Golden set:** three CC BY papers with 60 checked claims and 24 questions in `fixtures/golden/`, spot-checked by Claude on 2026-11-09.

## Comments

### 2026-11-11T20:00:00Z · Muhammad Hasham Qazi

Closed 2026-11-11 (owner OK): spec delivered. Every M1 core ticket is Done and M1 is accepted.
