# Backlog

Ideas that are wanted but not planned yet. Nothing here is built until the owner moves it into a milestone.

## Owner-requested, later

- **Chart and Table slide layouts (left out of M2, owner 2026-11-15).** Slides that redraw a Source's numbers as a chart, or its data as a table. Left out because re-plotting extracted numbers is the easiest way to misrepresent a Source; M2 shows real charts as Source figures, and numbers through Big number and Number row. If picked up, every plotted value and cell must be cited and checked exactly, like a Quote.
- **HTML export of slide decks (dropped from M2, owner 2026-11-14).** A single self-contained HTML file of a deck: arrow keys between slides, embedded fonts, clickable citations. Planned in the M2 product grilling, then dropped as not needed; PPTX and PDF cover sharing. If picked up, note that system fonts can only be embedded when their licence allows it.
- **Ollama integration.** Let Ollama serve the LLM as an alternative to the bundled llama.cpp. Added 2026-11-07.
- **Agentic harness.** An agent loop inside the app that can plan and run multi-step research tasks with tools over the Library and Notebooks. Scope not defined yet. Added 2026-11-07.
- **PhD project management.** Tasks, deadlines and milestones (quals, chapters, submissions), progress tracking and supervisor-meeting notes. For now a Project only groups Notebooks. Added 2026-11-07.
- **Dashboard with widgets.** A configurable dashboard of widgets such as conference deadlines and upcoming milestones. The widget list is still to be brainstormed. Added 2026-11-07.
- **Knowledge graph.** A graph of concepts, Sources and Notes and how they link. Already in the M4 plan; recorded here so it isn't lost. Added 2026-11-08.
- **LLM Wiki-style long-form context and reasoning.** The LLM builds and keeps up a persistent, interlinked set of Markdown pages distilled from the Sources, and reasons over that instead of over raw passages each time. Lets knowledge build up across Notebooks and over years. Added 2026-11-08.
- **Tag filtering, search and drill-down (important, v2).** Combine Source tags and Notebook tags in filters, search inside tagged Sources and Notebooks, and drill down by tag. v1 only creates and applies tags. Added 2026-11-08.
- **Data Table (literature matrix), strong M4 candidate (moved from M3, owner 2026-11-16).** An Artifact of rows and columns the user defines freely (for example one row per Source, columns such as Method, Dataset, N, Findings), edited by hand. Later, an option for the AI to fill cells, each with a citation. Added 2026-11-08.
- **More Source types** from the old Add sources mockup: copied text, websites, video links, books and textbooks, cloud drive. Web-based types clash with the fully-offline rule and need an owner decision first. Added 2026-11-08.
- **Design a new Voice from a description.** The user describes a voice in words and the app makes a new Voice for the Voice library (Qwen3-TTS VoiceDesign). Added 2026-11-08.
- **Rename a Voice.** Needs a new preview clip, since the clip says the name. Added 2026-11-08.
- **Clone a Voice from a recording.** The user imports a short clip and gets a new Voice from it. Added 2026-11-08.
- **More themes.** Named themes beyond the dark default (a light theme and others), chosen in Settings. The token layer is ready for it (ADR 0006). Added 2026-11-09.
- **Export a whole Notebook** as one archive that another Citadex user can import. For the open-source release. Added 2026-11-08.
- **Sound effects for clicks and other UI actions.** Short, quiet sounds, with a Settings switch to turn them off. Added 2026-11-11.
- **Resource optimisation across the app.** Memory, CPU and GPU use: idle LLM servers holding about 8 GB of VRAM, the dev app sharing the GPU with renders, startup and typing responsiveness. The owner felt typing lag in Settings › Add role on 2026-11-11; a measurement that day (41 keystrokes, no long tasks, no input event over 16ms) didn't reproduce it, and the GPU was busy with voice renders at the time. Added 2026-11-11.
- **BibTeX import check with a real Zotero export (CIT-108).** The code passed review; the owner's check with their own `.bib` export is deferred. Added 2026-11-11.
- **Pointing into Source figures in videos (skipped for later, owner 2026-11-14).** In a video, the red laser and the emphasis ring would point at the exact part of a Source figure the Presenter is talking about, such as one cell of a confusion matrix or one curve on a chart. Positions would come from the vision model (Qwen3.5-9B with its image projector) finding the named region and returning a box. Cost measured in M1.5: about 1.3–2.7 s per figure, no extra model or VRAM. Its accuracy at placing boxes was never measured. Skipped in the M2 spikes (CIT-204) because hand-placed points sometimes landed in the wrong place and the extra step wasn't worth it yet. For now, pointing is used only on slide text, where positions are exact, and never on Illustrations. To pick it up: a small spike measuring box accuracy on golden-set figures. Added 2026-11-14.
- **Cloud voice providers (opt-in).** API support for ElevenLabs and other voice generators for podcasts and the Presenter. A cloud service, so it clashes with the fully-offline rule and needs an owner decision first (opt-in only, off by default). Added 2026-11-11, widened 2026-11-13. The model side (OpenRouter and other AI model providers for script generation, Chat and the other LLM work) moved to M3 on 2026-11-16 (owner).
- **Video script writing overhaul (owner, 2026-11-16).** CIT-228 closed with a working script stage (plan, write, check, length, ending), and the owner will overhaul script writing as a whole. Known issues to start from:
  - Length depends on how much material the deck has. A 5-minute deck with about 25 claims lands near the −25% floor (550–683 words in real runs). Decide whether a thin deck should give a shorter video rather than padding.
  - Expansions use source text around each claim; with grounding off, nothing checks those sentences.
  - The checks are word-pattern rules and thresholds (first-person drop, 50% same-slide rewording, 70% near-duplicate, label strip), tuned on one notebook at 5 minutes in Standard style. Other lengths, styles and decks are untested.
  - A slide's uncovered Targets appear with its last sentence, so a bullet can appear without being spoken about.
  - Extra model calls (up to three expansion passes) add script time; not measured.
  - What the checks can't see (accuracy, flow, odd renderings such as "R 2 score") needs listening once CIT-229 records audio.

  The shared checker is `C:\Citadex\scratch\check_video.py`. Added 2026-11-16.

## Phase 2 (carried over from the planning kit)

- Edit a script or storyboard before rendering; regenerate a single segment, slide or line; reorder slides.
- Real-time read-aloud of documents (streaming TTS).
- Google Drive sync of the storage root. (The owner asked for it again on 2026-11-11.)
- Zotero sync and thesis citation styles. (BibTeX import and export moved into v1 on 2026-11-07.)
- Spoken answers to pause-and-ask in a host's voice.
- Anki export for flashcards.

## Later / maybe

- OCR for scanned PDFs.
- Web URLs, YouTube and audio files as sources.
- Live interruption of podcast hosts.
- Mac and Linux builds.
- Languages other than English.
- Cinematic video mode (video-model animation).
- Ask pause-and-ask questions by voice, using Gemma 4 12B's audio input.
- Re-check Fish Audio Drama 3 if its licence becomes permissive and a ≤ 10 GB quant appears.
- Search figures by image similarity, if EmbeddingGemma 2 wins the embedding bake-off.
- Short sound stings between podcast segments (MOSS-SoundEffect v2, Apache-2.0).
- **Author name splitting from PDF metadata** (seen 2026-11-10, CIT-136): one golden-set PDF ("Multimodal Sensing-Enabled…") shows authors as "Liangyue Yu and Ahmad": a given name stayed in the family field when the `Author` metadata string was split. Look at the split rules when the AI details step (CIT-102) lands.
- **Equations ground poorly in Chat (seen 2026-11-10, CIT-105 review).** "What is the exact formula given for Z-score normalization?" on the enriched Frontiers paper was refused ("couldn't find support"), although an `equation` passage holds `z = rac { ( X - \mu ) } { \sigma }`. Likely causes: the quote has to be copied character for character from LaTeX with spaces, or retrieval ranks the equation passage low. Check during CIT-151 or as its own ticket.
- **PDF metadata fill sets volume 1 and issue 1 on ACM CHI and UIST papers (seen 2026-11-10, CIT-102 review).** `3772318.3790667.pdf`, `3772318.3791076.pdf` and `2608.15861v2.pdf` get volume "1" and issue "1" with origin `pdf` (CIT-131). That looks like ACM template placeholder metadata. Check whether `1` really appears printed as the volume and issue before trusting it.
- **The AI details step found nothing for two papers (CIT-102 run).** `fbioe-13-1659002.pdf` and `sensors-25-04763.pdf` got no AI year or venue, although both print a journal header. Check what the model returned.
