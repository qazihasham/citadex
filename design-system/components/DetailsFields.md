# DetailsFields

The Bibliographic details form for one Source, shown inside a Sheet titled "Bibliographic details". Each field says where its value came from.

- Provide:
  * `value: BibDetails`: `type`, `authors: { given, family }[]`, `year`, `venue`, `volume`, `issue`, `pages`, `doi`, `url` and `citationKey`.
  * `origins`: per field, `pdf`, `bibtex`, `ai`, `user` or none.
  * `aiPage`: per AI-filled field, 1 or 2.
  * `onChange(next)`.
- Saving belongs to the Sheet's footer: a primary "Save details" and a ghost "Cancel".
- **Fields, in order:**
  * Type: a Select of article, conference paper, book, chapter, thesis, report, preprint and other.
  * Authors: an ordered list.
  * Year.
  * Venue.
  * Volume, Issue and Pages: one row of three on wide Sheets, stacked under 600px.
  * DOI and URL.
  * Citation key.
- **Origin line:** under each field, a quiet meta line says where its value came from: "From the PDF", "From BibTeX", "Found by AI on page 1" or "Edited by you".
  * A field with no value and no origin shows no line.
  * Editing a field changes its line to "Edited by you" at once.
- **Authors:** each author is a row of Given and Family TextFields with a ⋯ Menu (Move up, Move down, Remove).
  * "Add author" (a ghost Button with the `add` icon) sits under the list.
  * Alt+↑ and Alt+↓ on a focused author move it. A polite live region announces "Moved Patel to position 1".
- DOCX, PPTX and XLSX Sources start as type "other" with every field empty.
- **Citation key:** editable, with the hint "Used in your BibTeX exports. Changing it can break existing \cite commands."

## Reference

- **Built on:** `app/src/renderer/src/components/DetailsFields.tsx` (new), from the app's TextField, Select, Menu, Button and IconButton. No new primitive.
- **Layout:**
  * A column with `space-6` between fields (the Sheet rule).
  * Inside a field: the label, then the control `space-2` below, then the origin line `space-1` below that.
  * Volume, Issue and Pages are a grid of three with gap `space-3`, one column under `bp-compact`.
- **Author row:** a grid of `given · family · menu`, gap `space-2`, rows `space-2` apart.
- **Origin line:** `text-caption` in `ink-subtle`. "Edited by you" uses the same style and is never coloured.
- **Motion:** none for field changes. Moving an author is instant, since it's a frequent keyboard action.
- **ARIA:** the authors list is an `ol` labelled "Authors". Each row's Menu trigger is labelled "Options for author {n}".
