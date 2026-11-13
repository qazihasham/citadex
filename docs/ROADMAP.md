# Roadmap

Each milestone's outcome and its binding acceptance checks. The work itself is broken into tickets in `docs/tickets/` (each ticket's `milestone` names a milestone here). Acceptance for a milestone is written in full when that milestone is planned, so later milestones list scope only.

## M0 · Spikes

**Outcome:** evidence from the owner's machine that the models M1 needs fit, run fast enough and sound good. Spike code lives in `spikes/` and may be thrown away. No app, no UI.

Acceptance:
- [ ] llama.cpp, audio.cpp and stable-diffusion.cpp Windows CUDA builds are downloaded to C:, checksummed, pinned, and each runs once.
- [ ] Model load time is measured from C: (NVMe) and D: (HDD).
- [ ] LLM: Gemma 4 12B and Qwen3.5-9B each have prompt and generation tok/s and peak VRAM at 8K and 16K context recorded, plus a small grounding check on the golden set. A winner is chosen.
- [x] Podcast voices: the same 2-minute, 2-host script is voiced with MOSS-TTSD and VibeVoice 1.5B; peak VRAM is measured on a script of 10 minutes or more. **Owner's listening verdict recorded (human gate).**
- [x] More Hosts: a 4-Host script is voiced with VibeVoice 1.5B and its peak VRAM measured (VRAM done 2026-11-08: under 10.5 GB for 2, 3 and 4 Hosts. Listening failed 2026-11-09: cracking and blending in all renders; settings sweep in CIT-45. 2026-11-11: the voice model is now Higgs v3 BF16, 4-Host peak 9.7 GB). **Owner checks the four Voices stay distinct (human gate).** Passed 2026-11-11 on Higgs with Ryan, Siren, Lauren and Jarnathan: up to 4 Hosts. The result sets the most Hosts the app allows on this machine.
- [x] Parsing: one PDF, DOCX, PPTX and XLSX from the owner parse to structured text with page or slide numbers; equations come out as LaTeX; PDF figures are extracted at full resolution; time per file on CPU recorded.
- [ ] Embeddings: EmbeddingGemma 2 and Qwen3-Embedding-0.6B compared on golden-set questions. A winner is chosen.
- [ ] End to end: one paper → claim ledger → 5-minute grounded script → verification report → audio. Stage timings recorded and a 15-minute episode projected.
- [ ] No stage exceeds 10.5 GB peak VRAM (measured).
- [ ] `MODELS.md` shows every M0 slot as Accepted or Replaced, linked to its evidence in `docs/benchmarks/M0.md`.
- [ ] The VISION time targets are confirmed, or reset with the owner's OK.

Moved to the start of M2: presenter voice bake-off, illustrations, video render test.

## M1 · One Notebook that works

**Accepted 2026-11-11 (owner).**

**Outcome:** the owner installs the app, organises Notebooks on Home, imports their papers into a Notebook, chats with them with clickable citations, and makes a Deep Dive podcast with a verification report, fully offline.

Acceptance:
- [x] Electron + React + TypeScript app runs on Windows. A `check` command (typecheck, lint, fast tests) exists and is listed in `AGENTS.md`.
- [x] First run: choose the storage root on D: and the app-data and models location on C:; model files are checked against `models/MANIFEST.md`; GPU, VRAM and free disk are checked; each engine passes a self-test.
- [x] Home: Projects, Recent Notebooks, then all Notebooks (grid and list; create, rename, move to a Project, delete). The app opens on Home. Basic Trash: deleted Notebooks, Chats and Artifacts wait 30 days and can be restored. (Home and Trash moved from M1.5 on 2026-11-09.)
- [x] Import PDF, DOCX, PPTX and XLSX into the Library with per-file progress. Identical files become one Source. Source titles follow the order in `GLOSSARY.md`, and the user can rename them. A Notebook-only Source can be imported from its own location and later added to the Library. Chat is usable within 10 minutes of importing up to 30 Sources.
- [x] Notebook screen: Sources panel with Search your Library; Chats section with New chat; the two sections are resizable; each Chat keeps its own Source selection.
- [x] Answers cite passages; a citation opens the Source at the right page with the passage highlighted.
- [x] Studio: Deep Dive Audio with length choice (5, 10, 15, 20 or 30 minutes), a Line-up (2–4 Hosts, each with a Voice from the Voice library, previewable, and a Role) and Studio Source selection gives audio, a transcript with citations, and a verification report. A 15-minute episode meets the time target agreed in M0. The length is approximate (owner, 2026-11-11; CIT-178).
- [x] Settings: the default Line-up, and the Roles screen (list, add, edit, delete, restore a predefined Role to its default, restore all). Host counts the machine can't run are shown greyed out with the reason.
- [x] The grounding eval in `GROUNDING.md` runs with one command and meets its targets.
- [x] Jobs survive an app restart or engine crash and resume from the last completed stage.
- [x] Peak VRAM ≤ 10.5 GB across a full import and podcast run (measured).
- [x] All UI is built from the Citadex Navy design system.

## M1.5 · Library and organising

**Accepted 2026-11-11 (owner).** The Zotero `.bib` check moves to the Backlog with CIT-108.

**Outcome:** the owner manages their whole Library in one place: Sources are reused, tagged, cited from their thesis through BibTeX, kept free of duplicates and cleaned out to Trash. They keep their own Notes beside a Chat, and PDFs gain equations, table rows and a Figure catalogue without slowing import. Planned on 2026-11-09 (spec CIT-86).

Acceptance:
- [x] Home has a Library tab listing every Library Source (never Notebook-only ones) with title, authors and year, Source tags, "Used in N Notebooks" and date added. It can be sorted, searched (title, authors, year, venue, DOI, tag), filtered by one tag or "In no Notebook", and changed one row or many at a time.
- [x] Copy to Notebook and Move to Notebook work from a Notebook and the Library view. On a Notebook-only Source they first offer to add it to the Library.
- [x] Delete from Library shows one dialog naming the Notebooks it leaves. Restoring from Trash puts the Source back in every Notebook that still exists. Removing a Notebook-only Source sends it to Trash. A Source left in no Notebook after Remove or Move prompts Keep in Library or Move to Trash.
- [x] Source tags and Notebook tags can be applied, filtered one at a time, and renamed or deleted in Settings.
- [x] Bibliographic details fill offline from the user, BibTeX, PDF metadata and the AI, every non-user value word for word on the first two pages. They can be edited in a Details sheet, and the user's edits are never overwritten.
- [x] BibTeX export (selection, Notebook, Library) uses stable Citation keys and round-trips. BibTeX import matches, imports linked PDFs and reports what it skipped.
- [x] Possible duplicates (same DOI, or same title, first author and year) are flagged, and Keep both or Replace works.
- [x] Notes: Add note, a fast editor saving as you type, side by side with the Chat at 1280px and wider, Save to note (new or append) with live citations, Turn into a Source and Update Source, cited as "Your note".
- [x] Enrichment runs after Ready in the background, never blocking Chat or a podcast. It adds equations as LaTeX, table-row passages and figures with descriptions that are used for retrieval only. Enriching shows on the Source. The Source viewer has a Figures tab and renders equations.
- [x] The grounding eval still meets its targets with Enrichment's passages indexed.
- [x] Peak VRAM stays within the rule during Enrichment (measured).
- [x] All new UI is built from the Citadex Navy design system.

## M2 · Video and slides

Scope: presenter voice, illustration and render spikes first; whiteboard video in 16:9, 9:16 or both, as MP4 and an interactive HTML player; slides as PPTX, PDF and HTML; the AI chooses Source figures for slides and video and can say why; Export.

Moved in from the Backlog and M3 on 2026-11-13 (owner). Each group gets its own grilling before it is ticketed:
- Prompt editing for audio and video generation, and a Default prompts screen.
- "Open in Windows Explorer" for Sources and Artifacts; bulk export of Sources as a zip.
- A shared harness for the Chat and Studio agents.
- Scripts to Podcasts in bulk, the Citadex MCP server and skill files for the Claude and ChatGPT desktop apps and Codex, as one group: the MCP server gives those apps the Host names and script format, they write the script and send it back to be rendered.
- Forced alignment (from M3), only if the render spike shows segment-level timing is not enough to keep the cursor and highlights in sync with the Presenter.

Added 2026-11-14 (owner), each grilled with video:
- **Slides to video:** the user uploads slides (PPTX or PDF) and chooses the lecture length and teaching style. The Presenter explains each slide, using the Notebook's other Sources to explain further, with the same laser pointer, circles and highlights as other videos.
- **Illustration model setting:** FLUX.2 klein is the default and Z-Image Turbo an optional download, chosen in Settings › General (both videos and slides use Illustrations, so it isn't a Video-only setting).
- **Illustration style list** when making a video (owner, 2026-11-14): realistic, manga, anime, vector, flat 2D, tech hard-outline, cartoon, flat design illustration, monoline with one spot colour, soft 3D clay, gradient geometric. Each style's prompt must be specific enough that every Illustration in one video looks like the same set.
- **Artifact themes (owner, 2026-11-14):** eight looks for videos and slides, each with its own fonts, colours and a default Illustration style: Paper, Vivid, Bold, Calm, Whiteboard, Cozy, Academic, Night. The theme's colours always go into the Illustration prompts. Marker outline joins the Illustration styles (12 in all). Each theme's colours, fonts and default Illustration style can be customised in Settings › Artifact themes, with Restore default. Illustration prompts use the form-only style sheet and one seed per video (CIT-206 method B).
- **Focus for videos and slide decks:** when generating, the user can write a Focus (`GLOSSARY.md`) for what the script, slides and narration should concentrate on, as podcasts already allow.

## M3 · Formats and study tools

Scope: the other podcast formats (Brief, Critique, Debate, Lecture, Interview); forced alignment (unless M2 takes it) and pause-and-ask through each podcast's linked Chat; quiz and flashcards; Interactive Board (blank or made by the AI). Strong candidate: Data Table.

## M4 · Workspace and release

Scope: Annotations, linked Markdown notes, knowledge graph, global search; first-run model downloader with resume and checksums for clean machines; public GitHub release.
