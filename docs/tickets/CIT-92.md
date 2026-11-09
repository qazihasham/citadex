---
id: CIT-92
title: "M1.5 · Enrichment in the parse sidecar: equations, table rows, figures"
status: Backlog
labels: [Feature, pipeline]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-71]
blocks: [CIT-98]
related: [CIT-24]
duplicate_of: null
created: 2026-11-08T23:33:10Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:33:10Z
---

# M1.5 · Enrichment in the parse sidecar: equations, table rows, figures

## What to build

An `enrich` operation in the app's Docling sidecar, separate from the fast read that makes a Source Ready. For one PDF it returns:

* **equations as LaTeX**, each with its page;
* **tables cut into row passages**, each row with its header repeated, page and location;
* **figure records**: a full-resolution PNG (2× page scale), page, bounding box and caption when Docling links one.

The spike parser (CIT-24, `spikes/parse/`) is the prior art. It reports progress ("figures 3 of 12") as it goes, and can be cancelled between steps.

## Acceptance criteria

- [ ] Python tests on the committed CC BY fixture pages (the Frontiers page with Equation 1 and Figure 1) check: the LaTeX, a table row with its header, a figure record with page, box and caption, and the progress messages.
- [ ] The sidecar's contract test (main process to sidecar) covers `enrich`, progress and cancel.
- [ ] Offline: no model download at run time; models come from the Setup-checked folder.

## Comments

None.
