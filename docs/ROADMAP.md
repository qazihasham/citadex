# Roadmap

Each milestone's outcome and its binding acceptance checks. The work itself is broken into tickets in Linear (project "Citadex Notebook", one Linear milestone per milestone here). Acceptance for a milestone is written in full when that milestone is planned, so later milestones list scope only.

## M0 · Spikes

**Outcome:** evidence from the owner's machine that the models M1 needs fit, run fast enough and sound good. Spike code lives in `spikes/` and may be thrown away. No app, no UI.

Acceptance:
- [ ] llama.cpp, audio.cpp and stable-diffusion.cpp Windows CUDA builds are downloaded to C:, checksummed, pinned, and each runs once.
- [ ] Model load time is measured from C: (NVMe) and D: (HDD).
- [ ] LLM: Gemma 4 12B and Qwen3.5-9B each have prompt and generation tok/s and peak VRAM at 8K and 16K context recorded, plus a small grounding check on the golden set. A winner is chosen.
- [x] Podcast voices: the same 2-minute, 2-host script is voiced with MOSS-TTSD and VibeVoice 1.5B; peak VRAM is measured on a script of 10 minutes or more. **Owner's listening verdict recorded (human gate).**
- [ ] More Hosts: a 4-Host script is voiced with VibeVoice 1.5B and its peak VRAM measured (VRAM done 2026-11-08: under 10.5 GB for 2, 3 and 4 Hosts. Listening failed 2026-11-09: cracking and blending in all renders; settings sweep in CIT-45). **Owner checks the four Voices stay distinct (human gate).** The result sets the most Hosts the app allows on this machine.
- [x] Parsing: one PDF, DOCX, PPTX and XLSX from the owner parse to structured text with page or slide numbers; equations come out as LaTeX; PDF figures are extracted at full resolution; time per file on CPU recorded.
- [ ] Embeddings: EmbeddingGemma 2 and Qwen3-Embedding-0.6B compared on golden-set questions. A winner is chosen.
- [ ] End to end: one paper → claim ledger → 5-minute grounded script → verification report → audio. Stage timings recorded and a 15-minute episode projected.
- [ ] No stage exceeds 10.5 GB peak VRAM (measured).
- [ ] `MODELS.md` shows every M0 slot as Accepted or Replaced, linked to its evidence in `docs/benchmarks/M0.md`.
- [ ] The VISION time targets are confirmed, or reset with the owner's OK.

Moved to the start of M2: presenter voice bake-off, illustrations, video render test.

## M1 · One Notebook that works

**Outcome:** the owner installs the app, organises Notebooks on Home, imports their papers into a Notebook, chats with them with clickable citations, and makes a Deep Dive podcast with a verification report, fully offline.

Acceptance:
- [ ] Electron + React + TypeScript app runs on Windows. A `check` command (typecheck, lint, fast tests) exists and is listed in `AGENTS.md`.
- [ ] First run: choose the storage root on D: and the app-data and models location on C:; model files are checked against `models/MANIFEST.md`; GPU, VRAM and free disk are checked; each engine passes a self-test.
- [ ] Home: Projects, Recent Notebooks, then all Notebooks (grid and list; create, rename, move to a Project, delete). The app opens on Home. Basic Trash: deleted Notebooks, Chats and Artifacts wait 30 days and can be restored. (Home and Trash moved from M1.5 on 2026-11-09.)
- [ ] Import PDF, DOCX, PPTX and XLSX into the Library with per-file progress. Identical files become one Source. Source titles follow the order in `GLOSSARY.md`, and the user can rename them. A Notebook-only Source can be imported from its own location and later added to the Library. Chat is usable within 10 minutes of importing up to 30 Sources.
- [ ] Notebook screen: Sources panel with Search your Library; Chats section with New chat; the two sections are resizable; each Chat keeps its own Source selection.
- [ ] Answers cite passages; a citation opens the Source at the right page with the passage highlighted.
- [ ] Studio: Deep Dive Audio with length choice (5, 10, 15, 20 or 30 minutes), a Line-up (2–4 Hosts, each with a Voice from the Voice library, previewable, and a Role) and Studio Source selection gives audio, a transcript with citations, and a verification report. A 15-minute episode meets the time target agreed in M0.
- [ ] Settings: the default Line-up, and the Roles screen (list, add, edit, delete, restore a predefined Role to its default, restore all). Host counts the machine can't run are shown greyed out with the reason.
- [ ] The grounding eval in `GROUNDING.md` runs with one command and meets its targets.
- [ ] Jobs survive an app restart or engine crash and resume from the last completed stage.
- [ ] Peak VRAM ≤ 10.5 GB across a full import and podcast run (measured).
- [ ] All UI is built from the Citadex Navy design system.

## M1.5 · Library and organising

Scope: the Library view with Copy to Notebook, Move to Notebook and Remove from Notebook; deleting Sources to Trash and the pop-up for Sources left in no Notebook; Source tags and Notebook tags (create, rename, delete, apply); bibliographic details, BibTeX import and export, possible-duplicate flags with Keep both or Replace; Notes (Save to note, Add note, turn into a Source, Update Source); mature PDF processing: equations as LaTeX, tables, figures and diagrams described, indexed and usable as context, and a catalogue of figures ready for reuse in M2.

## M2 · Video and slides

Scope: presenter voice, illustration and render spikes first; whiteboard video in 16:9, 9:16 or both, as MP4 and an interactive HTML player; slides as PPTX, PDF and HTML; the AI chooses Source figures for slides and video and can say why; Export.

## M3 · Formats and study tools

Scope: the other podcast formats (Brief, Critique, Debate, Lecture, Interview); forced alignment and pause-and-ask through each podcast's linked Chat; quiz and flashcards; Interactive Board (blank or made by the AI). Strong candidate: Data Table.

## M4 · Workspace and release

Scope: Annotations, linked Markdown notes, knowledge graph, global search; first-run model downloader with resume and checksums for clean machines; public GitHub release.
