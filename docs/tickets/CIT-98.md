---
id: CIT-98
title: "M1.5 · Enrichment job: background run, re-index, Enriching state, settings"
status: Backlog
labels: [Feature, data, pipeline, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-70, CIT-77, CIT-78, CIT-90, CIT-92]
blocks: [CIT-104, CIT-105]
related: []
duplicate_of: null
created: 2026-11-08T23:33:56Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:33:56Z
---

# M1.5 · Enrichment job: background run, re-index, Enriching state, settings

## What to build

Enrichment becomes a low-priority job type on the Jobs queue.

**When it runs:**

* It starts for each PDF after Ready, and only when nothing else is waiting.
* It yields to any Chat question or podcast stage at the scheduler, and resumes after a restart.

**What it does:**

* It calls the sidecar's `enrich`, then re-indexes the Source with equation LaTeX in passages and table-row passages with headers.
* Old citations keep their stored quotes.

**What you see:**

* The SourceRow and LibraryRow show the Enriching state ("Enriching · tables", "Enriching · figures 3 of 12"), and the Source stays tickable and usable.

**Settings:**

* A switch "Enrich new Sources automatically" (on).
* When it's off, a Source's menu offers "Enrich now".

Figure descriptions are the next ticket. Here, figures are stored with their captions only.

## Acceptance criteria

- [ ] Enrichment and Jobs tests (fake sidecar):
  * Runs only on an idle queue.
  * Preempted by a Chat request and resumed.
  * Survives a restart.
  * Re-index adds table-row and equation passages.
  * The switch and "Enrich now".
- [ ] Screen tests: the Enriching row state in a Notebook and the Library view, and the setting. `npm run check` passes.
- [ ] (Reviewer) On the owner's PDF with 15 equations, the Source is usable in Chat while Enriching runs, and the GPU and the Chat are never blocked by it.

## Comments

None.
