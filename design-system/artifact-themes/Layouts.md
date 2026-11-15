# Slide layouts

**Only for videos and slide decks** (see `README.md` in this folder); never used in the app UI.

A Slide layout is how one slide arranges its content (`docs/GLOSSARY.md` › Slide layout). Every slide in a deck or video has exactly one. The Slides Job picks it per slide and fills the fields made for it. A Scene (`Scene.md`) draws any layout in any Artifact theme, in 16:9 and 9:16, as a still (decks, PDF, PPTX) or on the timeline (videos). Decided by the owner on 2026-11-15; the layouts replace the four `kind`s (title, content, recap, Sources).

## Rules for every layout

- **Grounded.** Every number, date, quote, definition and factual line carries a citation marker and goes through the claim check (`docs/GROUNDING.md`).
  - A Quote is the passage's exact words, checked character for character.
  - A fact that fails the check removes its part. If the layout then has too little left, the slide falls back to Bullets, or is dropped.
  - Statement, Question, Recap and Closing add no new facts: they restate cited points in fewer words.
- **Limits are word counts.** Over a limit, the line is rewritten shorter or the content moves to the next slide. Text never shrinks below its token size (Code is the one exception, see Code). Titles are at most two lines.
- **Pictures.** "Picture" means a Source figure (CIT-222) or an Illustration (CIT-223).
  - Source figures are never cropped: they are letterboxed on the `at-paper-shade` matte, with the credit.
  - Illustrations may be cropped to fill their frame.
  - A layout that crops (Full picture, Picture grid) takes Illustrations only. A Source figure picked for one switches to Picture with caption.
  - A picture layout is used only when a picture exists; otherwise the slide uses the text layout named under Fallback.
- **Choosing**, done by the Slides Job:
  - Title is first. Recap, Sources and Closing are last, in that order.
  - Never the same layout three slides in a row.
  - Agenda only in decks of 10 or more slides; Section divider only with 3 or more sections.
  - Statement and Question each at most once per 6 slides.
  - A 12-slide deck uses at least 5 different layouts.
  - Picture layouts follow the pictures available.
  - Slide instructions can steer the choice ("more big numbers", "mostly pictures"). There is no per-slide picking in M2.
- **Slide count.** The target ("about 12") counts every slide except Sources and Closing.
- **16:9 and 9:16.** Side-by-side parts stack in 9:16, in reading order. Repeated items (numbers, cards, steps, timeline points, grid pictures) cap at 3 in 9:16; a fourth moves to the next slide. Bullets cap at 3 in 9:16, as in `Scene.md`.
- **Video.** Parts appear in reading order as the Presenter reaches them: bullets and items one by one, with `at-dur-bullet`, `at-ease-enter` and `at-stagger` between items said together. Numbers appear already showing their real value: they fade and scale in (from 96%), and never count up, so no frame shows a wrong number. The laser and emphasis ring may target any part listed under Targets.
- **PPTX** builds each layout from editable text boxes and pictures in the same positions (CIT-227). The PDF prints the still.
- **Speaker notes:** 2–4 talking points plus the cited quotes, on every layout except Sources. On Code, they follow the explaining order below.
- **Tokens only.** Sizes come from the `--at-*` tokens (`tokens.css.md`). Centred text never runs wider than `at-measure-centred`. Repeated items sit `at-gap-item` apart. Cards and boxes use `at-paper-shade`, a 1px `at-line` edge, `at-radius-frame` and `at-pad-card` inside.

## The layouts

Limits are in words. "Title" means the slide title (`at-text-title`), at most 9 words and 2 lines; "16:9" and "9:16" describe the arrangement inside the safe area.

### Opening and structure

| Layout | Fields and limits | 16:9 | 9:16 | Targets | Fallback |
| --- | --- | --- | --- | --- | --- |
| **Title** | deck title (`at-text-hero`, 2 lines), subtitle 14, Notebook name | Left-aligned block, vertically centred; a short accent rule above the title | The same block at the top third | title | — |
| **Agenda** | Title; 3–6 numbered sections, 6 words each | Numbered list in one column (two columns past 4 items) | One column, 3 items per slide | each item | Bullets |
| **Section divider** | section number (`at-text-divider`, `at-accent`), section title 6 words | Number left, title right of it, both vertically centred | Number above title, centred | title | — (skipped) |

### Text

| Layout | Fields and limits | 16:9 | 9:16 | Targets | Fallback |
| --- | --- | --- | --- | --- | --- |
| **Bullets** | Title; up to 5 bullets (8 with one sub-level when Slide instructions allow) | Text column, full width capped at 70% | Title, then up to 3 bullets | each bullet, highlight phrase | — |
| **Two columns** | Title; two headings of 4 words, 2–4 bullets each, 10 words per bullet | Two equal columns, `at-gap-column` apart | Columns stacked, heading first | each heading, each bullet | Bullets |
| **Statement** | one sentence, 16 (`at-text-statement`), cited | Centred, at most `at-measure-centred` | Centred | the sentence, highlight phrase | Bullets |
| **Quote** | exact quote, 40 (`at-text-quote`), credit "Author, Year · Source title" | Large opening quote mark in `at-accent`, quote centred, credit below in `at-text-caption` | The same, centred | the quote, highlight phrase | — (dropped) |
| **Definition** | term, 4 (`at-text-statement`, `at-weight-title`); definition, 30, cited | Term on top, definition below in a card | The same | term, definition | Bullets |
| **Question** | one question, 16 (`at-text-statement`) | Centred, with a large `?` mark in `at-accent` behind it at low opacity | Centred | the question | — |

### Numbers

| Layout | Fields and limits | 16:9 | 9:16 | Targets | Fallback |
| --- | --- | --- | --- | --- | --- |
| **Big number** | figure (`at-text-number`, `at-accent`), label 6 (`at-text-label`), context 16, cited | Figure left with its label under it; the context line right | Figure, label and context stacked and centred | the figure, the context | Statement |
| **Number row** | Title; 2–4 figures (`at-text-number-row`), label 6 each, each cited | Figures in a row, `at-gap-item` apart, labels under them | Figures stacked, 3 at most | each figure | Bullets |

### Pictures

| Layout | Fields and limits | 16:9 | 9:16 | Targets | Fallback |
| --- | --- | --- | --- | --- | --- |
| **Text and picture** | Title; up to 4 bullets; one picture | Text 55% left, picture right (today's media slide) | Title, picture, 3 bullets | each bullet, the picture (or a box in it) | Bullets |
| **Picture and text** | as Text and picture | Mirrored: picture left | As Text and picture | as above | Bullets |
| **Full picture** | one Illustration; title 8 on a band | The Illustration fills the canvas; the title sits on an `at-paper` band at the bottom | The same, with the band at the bottom | the picture | Text and picture |
| **Picture with caption** | Title; one picture; caption 16 | Picture centred and as large as fits; caption below (the credit, for a figure) | Title, picture, caption | the picture, or a box in it | Bullets |
| **Two pictures** | Title; two pictures, label 5 each | Two equal frames side by side, labels under them | Frames stacked | each picture | Text and picture |
| **Picture grid** | Title; 3–4 Illustrations, label 5 each | 3 or 4 square frames in a row (2×2 for 4) | Frames stacked, 3 at most | each picture | Bullets |

### Relations

| Layout | Fields and limits | 16:9 | 9:16 | Targets | Fallback |
| --- | --- | --- | --- | --- | --- |
| **Comparison** | Title; two headings, 4 each ("A" and "B"); 3–5 matched points per side, 10 each | Two cards side by side with matched points on the same rows; a thin `at-line` divider | Cards stacked | each heading, each point | Two columns |
| **Pros and cons** | Title; 3–5 pros and 3–5 cons, 10 each | Two cards: a `+` mark in `at-accent-3` and a `−` mark in `at-accent-2` (marks, not colour alone) | Cards stacked | each point | Two columns |
| **Steps** | Title; 3–5 numbered steps, 6 each | Numbered circles in a row, joined by hand-drawn arrows (`at-stroke`, `at-ink-muted`), labels under them | Vertical, top to bottom, 3 at most | each step | Bullets |
| **Timeline** | Title; 3–6 points: date plus 8, each cited | A horizontal line with dots, dates above and labels below | A vertical line, 3 at most | each point | Bullets |
| **Cards** | Title; 3–6 cards: heading 4 (`at-text-label`, `at-weight-strong`) plus a line of 12 | A grid: 3 in a row, or 2×2, or 3×2 | One column, 3 at most | each card | Bullets |
| **Cause and effect** | Title; one cause, 10; 2–3 effects, 10 each (or the reverse), cited | Cause card left; arrows fanning to effect cards on the right | Cause on top, arrows down to the effects | cause, each effect | Bullets |

### Code

| Layout | Fields and limits | 16:9 | 9:16 | Targets | Fallback |
| --- | --- | --- | --- | --- | --- |
| **Code** | Title; one Code listing from a Source (exact, with its language and original line numbers), up to 16 lines of 70 characters; credit "Source title · page" | The code fills the area under the title on an `at-paper-shade` card; line numbers in `at-ink-muted` left of the code; credit below in `at-text-caption` | The same, up to 12 lines of 40 characters | the whole block, any line range | Bullets describing the code |

- **Only from a Source.** The layout is used only when a Source has a Code listing (captured when the Source is read, CIT-251). The code is the listing's exact text, checked character for character like a Quote, with its citation. The AI never writes or edits code.
- **Excerpts.** Longer code shows the important lines, with a `…` line where lines are skipped. Line numbers stay those of the original. Lines never wrap.
- **The one size exception.** If the chosen excerpt is only a few lines or characters over the limit, the text steps down from `at-text-code` towards `at-text-code-min`. At the smallest size it fits 20 lines of 80 characters in 16:9 and 15 lines of 48 characters in 9:16. If it still doesn't fit, the excerpt is cut further, or the slide falls back.
- **Look.** `at-font-code` for all themes. Syntax colours reuse the theme: keywords `at-accent`, strings `at-accent-2`, comments `at-ink-muted`, everything else `at-ink`. Never `at-accent-3` or `at-accent-4` (not for text).
- **Explaining it.** The whole block shows at once. Speaker notes and narration first say in general what the code does, then, where the code has them, walk through the important methods or lines by range ("Lines 3–5: …"). How many ranges depends on the code. Every explanation is grounded in the Source's own text about the code, and anything unsupported is cut. In videos, an `at-highlight` band sits behind the line range being explained (one range at a time), and the laser and emphasis ring can target any range. Stills (deck, PDF, PPTX) show no band.
- **PPTX:** the code is an editable text box in the same font and colours.

### Ending

| Layout | Fields and limits | 16:9 | 9:16 | Targets | Fallback |
| --- | --- | --- | --- | --- | --- |
| **Recap** | Title ("Key points"); 3–4 points, 12 each, restating cited points | Numbered points in one column | The same, 3 at most | each point | — |
| **Sources** | Title ("Sources"); one line per Source from its Bibliographic details (not written by the AI) | List, small (`at-text-caption`), two columns past 6 | One column | — | — |
| **Closing** | takeaway line, 16 (`at-text-statement`), restating a cited point; Notebook name below | Centred, the takeaway in `at-font-display` | Centred | the takeaway | — |

## Reference

- **Data:** each slide is `{ layout, title?, kicker?, …fields of its layout, notes, citations }`. The Slides Job asks the LLM for a JSON-schema object per layout (one schema per layout, as the Deep Dive script uses), then checks the limits and rules above before saving.
- **Renderer:** the CIT-216 Scene renderer gains one function per layout. Shared parts (Title, BulletList, FigureFrame, IllustrationFrame, card, connector arrow) are reused, not copied. Overflow splitting stays pure and testable with a fake measure.
- **Stills:** the stills command renders every layout in every theme in both formats from a fixture deck, for review.
- **Theme editor:** the live sample in Settings › Artifact themes can switch between 4 layouts (Bullets, Statement, Big number, Text and picture). ThemeCard keeps its single content slide.
- **Not in M2:** charts and tables (`docs/BACKLOG.md`).
