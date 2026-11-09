---
id: CIT-97
title: "M1.5 · Bibliographic details: fields, PDF metadata, the Details sheet"
status: Backlog
labels: [Feature, data, ui]
milestone: M1.5
parent: CIT-86
blocked_by: [CIT-88, CIT-91]
blocks: [CIT-102, CIT-103, CIT-107]
related: []
duplicate_of: null
created: 2026-11-08T23:33:55Z
started: null
completed: null
canceled: null
updated: 2026-11-08T23:33:55Z
---

# M1.5 · Bibliographic details: fields, PDF metadata, the Details sheet

## What to build

**Fields:** Sources carry Bibliographic details: type, authors, year, venue, volume, issue, pages, DOI, URL and Citation key.

**Origins:** each field records its origin: user, bibtex, pdf-metadata or ai. A user edit is never overwritten.

**PDF metadata:**

* This ticket fills fields from the PDF's own metadata (XMP or document info), plus a DOI found by pattern.
* A value is kept only if it appears word for word on the first two pages, using the same tolerant matching as titles.
* DOCX, PPTX and XLSX start as type "other" with nothing filled in.

**Where they show:**

* LibraryRows show first authors and year.
* Library search also matches authors, year, venue and DOI.
* "Edit details" in the LibraryRow and SourceRow menus opens the Details sheet, which shows each field's origin.

## Acceptance criteria

- [ ] Bibliography module tests:
  * Origin order (user > bibtex > pdf-metadata > ai).
  * A user edit survives later fills.
  * A metadata value not on the first two pages is rejected.
  * DOI pattern.
  * Non-PDF defaults.
- [ ] Run on the three golden-set PDFs: report which fields fill and that every filled value is on pages 1–2.
- [ ] Screen tests: Details sheet edit and save, the origin labels, search by author and DOI. `npm run check` passes.

## Comments

None.
