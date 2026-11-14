# Vision

What Citadex Notebook is and what "done" means. This changes only when the owner changes their mind, never because building got hard. Terms are defined in `GLOSSARY.md`.

## Who and why

One PhD student on one Windows PC, from year 1 to the defense. They need one private, offline home for their papers and documents, and a way to listen to, watch and question them instead of only reading them. Later it becomes an open-source GitHub project for people with similar hardware.

## What it does

- **Library:** every Source (PDF, DOCX, PPTX, XLSX) is held once. Auto titles, bibliographic details, BibTeX import and export, duplicate detection, Source tags.
- **Organising:** Notebooks use Sources from the Library; Projects group Notebooks; Notebook tags; Trash.
- **Grounded chat:** many Chats per Notebook, each with its own Source selection. Answers cite exact passages; a citation opens the page with the passage highlighted.
- **Podcasts:** 2–4 Hosts, each with a Voice from a built-in Voice library (with preview) and a Role the user can define; Hosts call each other by name; the most Hosts allowed depends on the machine's measured limits; formats Deep Dive, Brief, Debate, Critique, Lecture, Interview; custom length up to long-form. Must not sound AI-generated.
- **Pause-and-ask:** pause a podcast, ask in its linked Chat; the answer knows the current moment and cites Sources.
- **Videos:** one presenter, whiteboard look with energetic colour accents and Source figures; 16:9 or 9:16 (the user picks one per video; the other can be made later from the same video); MP4, played in the app with its transcript and citations (owner, 2026-11-14).
- **Slides:** PPTX and PDF, using Source figures where they fit. HTML export was dropped (owner, 2026-11-14; see `BACKLOG.md`).
- **Study and thinking tools:** quiz, flashcards, Notes, Interactive Boards (blank or made by the AI).
- **Research workspace (later):** Annotations on PDFs, linked Markdown notes, knowledge graph, global search.

## Non-negotiables

| Rule | Value |
| --- | --- |
| Network | Fully offline at runtime. No cloud fallback, no telemetry |
| Grounding | Nothing made up, ever. Every factual claim cites a passage and passes verification, or it is cut (`GROUNDING.md`) |
| GPU | RTX 4070, 12 GB. One heavy model on the GPU at a time; peak ≤ 10.5 GB, measured. Up to 10.7 GB is accepted when it buys a clearly better podcast voice model (owner, 2026-11-09) |
| Memory | 32 GB RAM, about 16 GB of it used by other apps |
| Storage | Models, engines, app, database and index on C: within about 50 GB. Sources, Artifacts and Trash on D: (`adr/0003`) |
| Sources | Source files are never modified |
| Licences | Citadex is open source. Code dependencies: permissive (Apache-2.0, MIT, BSD, ISC, Zlib, BSL-1.0, 0BSD, PSF-2.0, CNRI-Python), public domain or CC0, OFL for fonts, and MPL-2.0 for libraries used unmodified. Model weights and voice clips may also be CC-BY-4.0 or under non-commercial, research or revenue-capped model licences (owner, 2026-11-10), each credited with its terms in the app and README. Code dependencies: avoid GPL, AGPL and LGPL. This is a soft rule: prefer permissive open source, but when a copyleft option is the obviously better choice, use it rather than settle for a weaker one (owner, 2026-11-13) |
| Language | English only |
| Speed | 10–20 min to make a 10-min podcast is fine. One click gives a final output; no draft step in v1 |

## v1 is done when

1. Importing 1–30 mixed Sources works, and grounded chat is usable within 10 minutes of the import finishing.
2. One click makes a 15-minute, 2–4 Host podcast in about 30 minutes, with a verification report showing zero unsupported claims.
3. One click makes a 5-minute whiteboard video, in 16:9 or 9:16, in about 30 minutes. Both formats are supported; each video is made in the one chosen (owner, 2026-11-14).
4. Slides, quiz, flashcards and Interactive Boards are made from a Notebook's Sources.
5. Pause-and-ask returns a cited answer that knows the current podcast moment.
6. Library and organising work as described above, including BibTeX import and export.
7. Everything runs offline within the GPU, memory and storage rules above.

The time targets are checked in M0 and may be reset there with the owner's OK.

## Not in v1

See `BACKLOG.md`. In short: editing or regenerating parts of Artifacts, read-aloud, cloud sync, Zotero sync, OCR, web or video Sources, live interruption of hosts, Ollama, an agentic harness, PhD project management and dashboards, Mac and Linux, other languages.
