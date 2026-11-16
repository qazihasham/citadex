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

Scope: presenter voice, illustration and render spikes first; whiteboard video in 16:9 or 9:16 (one per video, the other made on demand), as MP4, played in the app with its transcript and citations; slides as PPTX and PDF; the AI chooses Source figures for slides and video and can say why; Export.

Moved in from the Backlog and M3 on 2026-11-13 (owner). Each group gets its own grilling before it is ticketed:
- Prompt editing for audio and video generation, and a Default prompts screen.
- "Open in Windows Explorer" for Sources and Artifacts; bulk export of Sources as a zip.
- A shared harness for the Chat and Studio agents.
- Scripts to Podcasts in bulk, the Citadex MCP server and skill files for the Claude and ChatGPT desktop apps and Codex, as one group: the MCP server gives those apps the Host names and script format, they write the script and send it back to be rendered. (The MCP server and skill files moved to M3 on 2026-11-16, owner; whether Scripts to Podcasts in bulk goes with them, since it relies on the MCP server, is still to be decided.)
- Forced alignment (from M3), only if the render spike shows segment-level timing is not enough to keep the cursor and highlights in sync with the Presenter.

Added 2026-11-14 (owner), each grilled with video:
- **Slides to video:** the user uploads slides (PPTX or PDF) and chooses the lecture length and teaching style. The Presenter explains each slide, using the Notebook's other Sources to explain further, with the same laser pointer, circles and highlights as other videos.
- **Illustration model setting:** FLUX.2 klein is the default and Z-Image Turbo an optional download, chosen in Settings › General (both videos and slides use Illustrations, so it isn't a Video-only setting).
- **Illustration style list** when making a video (owner, 2026-11-14): realistic, manga, anime, vector, flat 2D, tech hard-outline, cartoon, flat design illustration, monoline with one spot colour, soft 3D clay, gradient geometric. Each style's prompt must be specific enough that every Illustration in one video looks like the same set.
- **Artifact themes (owner, 2026-11-14):** eight looks for videos and slides, each with its own fonts, colours and a default Illustration style: Paper, Vivid, Bold, Calm, Whiteboard, Cozy, Academic, Night. The theme's colours always go into the Illustration prompts. Marker outline joins the Illustration styles (12 in all). Each theme's colours, fonts and default Illustration style can be customised in Settings › Artifact themes, with Restore default. Illustration prompts use the form-only style sheet and one seed per video (CIT-206 method B).
- **Product decisions (owner, 2026-11-14, M2 product grilling):**
  - One pipeline: Sources → script → slide deck → Presenter narration → render. Slide decks are built first; videos build on them.
  - Two Studio tools, Video and Slides. Slides to video is a mode of the Video sheet, with an upload button that imports the deck as a Notebook-only Source (ticked by default; unticking adds it to the Library). The deck is shown as it is: no Artifact theme or Illustrations; the laser, ring and highlighter only on real text; no pointing on image-only pages. PPTX decks are converted with LibreOffice.
  - Video sheet: Length 3, 5, 10, 15 or 25 minutes (10 by default), format 16:9 (default) or 9:16, Artifact theme, Illustration style, Presenter, Teaching style, Focus, Slide instructions, Sources. Slides sheet: about 8, 12 or 20 slides (12 by default), theme, Illustration style, Focus, Slide instructions, Sources. Lengths and slide counts are targets, not limits, as with podcasts. Slides to video warns, without blocking, when the deck has more than about 4 slides per minute.
  - Slide instructions loosen the calm rules (at most about 8 bullets and one level of sub-bullets); text never shrinks below the theme's bullet size and overflow goes to a new slide.
  - Each video is made in one format; the other can be made later inside the same Artifact (only the render repeats).
  - The video view works like the podcast view: player, following transcript, citation chips, pause-and-ask, chapters per slide. Export gives the MP4.
  - Slide decks carry numbered citation markers and a closing Sources slide; PPTX speaker notes hold the cited quotes. Videos show citation markers on slides only when the user ticks "Show citations in the video" (unticked by default); in Slides to video they are overlaid very small at the bottom.
  - The AI picks Source figures to give the slides context and keeps a one-line reason, shown under "Why this figure?" in the app. Videos and slide decks get a Verification report; Illustrations are exempt (GROUNDING rule 10).
  - Length also offers Custom, 1–60 minutes. No time estimate in the sheet.
  - A generated video opens on a title slide with a spoken welcome ("Today we're looking at…") and closes with a recap slide of 3–4 key points and a short Sources card; slide decks have the same title and recap slides. Slides to video adds only the Sources card. Source figure credits always show.
  - At most one picture per slide: a Source figure where it gives context, otherwise an Illustration where it helps. Text-heavy slides may have none.
  - FLUX.2 klein (about 6 GB) joins the Setup downloads; Z-Image Turbo is downloaded or deleted in Settings › General. Without an Illustration model, videos and decks are made without Illustrations and the sheet says so.
  - Video and slide jobs use the job queue and progress display, with steps: writing the script, checking claims, choosing figures, drawing Illustrations, recording narration, rendering.
  - A Slides Artifact's menu has Make video: Slides to video on that deck, keeping its theme, Illustrations and exact text positions.
  - Slides export as PPTX and PDF (HTML dropped, see `BACKLOG.md`). PPTX speaker notes hold 2–4 talking points plus the cited quotes.
  - Settings › Artifact themes edits each theme's colours (background, ink, four accents), fonts (bundled only) and default Illustration style, with a live sample slide, Restore default and a contrast check.
  - Themes can be added (New theme copies an existing one, needs a unique name; user themes can be renamed and deleted; the eight built-ins can be edited and restored but not deleted). Each theme has an editable Illustration colours phrase, prefilled, with Restore. A second section, Illustration styles, edits each style's form-only description and adds new styles copied from an existing one. The no-text ending of every Illustration prompt is fixed and hidden (GROUNDING rule 10). Draw sample draws one Illustration, getting the GPU ahead of queued jobs as Chat does. Fonts: a search box over the bundled fonts (plus a few more general ones) and the fonts installed in Windows, labelled "On this computer"; PPTX only names a font, so other computers may substitute it.
  - **Queue manager:** a Queue button in the App bar (count badge) opens a side Sheet of every job across Notebooks (running, queued in order, finished; failed stay until retried or removed) with progress; its expand button opens the Queue manager screen with each Job's steps, status, progress and time per step, the current item ("Illustration 4 of 9"), errors and the settings the Job started with. It covers every job type, podcasts included. Pause queue stops the running job, unloads its models from the GPU and starts nothing until resumed. Pausing one job frees the GPU and lets the next start. A resumed job continues from its last finished piece (each Illustration, narration line and step is saved); rendering restarts its current format. Queued or paused jobs are removed at once with Undo; cancelling the running job asks first. Drag handles plus Move up, Move down and Run next reorder; nothing interrupts the running job, and Chat still gets the GPU first. Paused state survives restarts. Closing Citadex while a job runs asks first; jobs continue next time.
  - A video or deck keeps a copy of the theme and Illustration style it was made with, so later edits or deletions never change it; Make 9:16 version and Make video use that copy. If a theme's default Illustration style is a user style that gets deleted, the theme falls back to its built-in default (or, for a user theme, to the style of the theme it was copied from).
  - Paper is the default Artifact theme on a new install.
  - Settings › Video: Default Presenter, length, format, Teaching style. Settings › Slides: default Slide instructions and slide count. Settings › Artifact themes marks the default theme. Settings › General: the Illustration model.
- **Slide layouts (owner, 2026-11-15, layouts grilling):** 27 Slide layouts (`design-system/artifact-themes/Layouts.md`) replace the four slide kinds: Title, Agenda, Section divider, Bullets, Two columns, Statement, Quote, Definition, Question, Big number, Number row, Text and picture, Picture and text, Full picture, Picture with caption, Two pictures, Picture grid, Comparison, Pros and cons, Steps, Timeline, Cards, Cause and effect, Code, Recap, Sources, Closing. Code (owner, 2026-11-15) shows a Code listing from a Source exactly, and is the one layout whose text may step down a little to fit.
  - The AI picks each slide's layout and fills that layout's fields. Slide instructions steer the choice; there is no per-slide picking in M2.
  - Every number, date, quote and definition is cited and checked. Quotes are exact words.
  - Word limits per layout; overflow moves to the next slide, and text never shrinks.
  - Variety rules: never three of one layout in a row; Agenda only for 10 or more slides; Section divider only with 3 or more sections; Statement and Question each at most once per 6 slides; at least 5 layouts in a 12-slide deck.
  - The slide-count target counts every slide except Sources and Closing. Closing comes last, after Sources: a takeaway line plus the Notebook name.
  - Source figures are never cropped; Illustrations may be.
  - Every layout works in 16:9 and 9:16, in video (numbers appear with their real value, no count-up) and in PPTX as editable text.
  - The theme editor's live sample can switch between Bullets, Statement, Big number and Text and picture; ThemeCard is unchanged.
  - Charts and tables are in the backlog.
- **Focus for videos and slide decks:** when generating, the user can write a Focus (`GLOSSARY.md`) for what the script, slides and narration should concentrate on, as podcasts already allow.

Acceptance (owner, 2026-11-14), measured on the RTX 4070:
- [ ] One click makes a 5-minute video (16:9, Paper, with Illustrations) in about 30 minutes, with a Verification report showing zero unsupported claims.
- [ ] One click makes a 12-slide deck, exported as PPTX and PDF, in about 10 minutes; the PPTX opens in PowerPoint with editable text and speaker notes.
- [ ] Slides to video on one of the owner's 20-slide decks makes a 10-minute video from both its PDF and its PPTX; the laser, ring and highlighter land on the right text in the owner's spot-check.
- [ ] Make 9:16 version of that 5-minute video finishes in about 15 minutes without re-running narration or Illustrations.
- [ ] Pause queue brings GPU memory back to idle within 10 seconds; a resumed Job finishes, and its output matches one made without pausing.
- [ ] A new theme made in Settings (new colours, a system font, a new Illustration style) gives a video and a deck in that look.

## M3 · Formats and study tools

Scope: the other podcast formats (Brief, Critique, Debate, Lecture, Interview); forced alignment (unless M2 takes it) and pause-and-ask through each podcast's linked Chat; pop-up quizzes in between podcasts and videos to check understanding, with a Settings switch to turn them off; a Teaching + Quizzing skill that teaches and quizzes on concepts; MCP support; skills for Claude, ChatGPT and other models; OpenRouter and other cloud model support.

Changed 2026-11-16 (owner). Quiz and flashcards, the Interactive Board and the Data Table moved to M4. The MCP server and the skill files for the Claude and ChatGPT desktop apps and Codex moved here from M2. Cloud models came from the Backlog: opt-in and off by default, and they clash with the fully-offline rule, so the owner decides that first. Each group gets its own grilling before it is ticketed.

## M4 · Workspace and release

Scope: Annotations, linked Markdown notes, knowledge graph, global search; quiz and flashcards; Interactive Board (blank or made by the AI); Data Table (the literature matrix: rows and columns you define; strong candidate); first-run model downloader with resume and checksums for clean machines; public GitHub release. Quiz and flashcards, the Interactive Board and the Data Table moved here from M3 on 2026-11-16 (owner).
