# Tickets

One Markdown file per ticket, named by its ID: `CIT-112.md`. IDs count up from the highest existing number and are never reused. Only Claude Code writes these files.

## Front matter

```yaml
---
id: CIT-112
title: "M1 · Smarter repair and writer quotes, and a clear message when every sentence is cut"
status: Done                # Backlog | Todo | In Progress | In Review | Done | Canceled
labels: [Improvement, pipeline]   # one type (Feature, Bug, Improvement) plus areas (spike, ui, design-system, pipeline, data), and human-gate when the owner must listen, look or decide
milestone: M1               # M0, M1, M1.5, M2, M3, M4 (names in docs/ROADMAP.md)
parent: CIT-54              # or null
blocked_by: [CIT-79]
blocks: []
related: []
duplicate_of: null
created: 2026-11-09T07:47:11Z
started: 2026-11-09T08:02:55Z   # set when it first goes In Progress, else null
completed: 2026-11-09T08:37:42Z # set when Done, else null
canceled: null                  # set when Canceled, else null
updated: 2026-11-09T08:37:42Z   # every change to the file
---
```

Times are UTC, ISO 8601. Lists are always present, empty when there is nothing. Relations are written on both tickets: if A has `blocked_by: [B]`, B has `blocks: [A]`.

## Body

The title as a heading, then the sections tickets have always had: **Goal** (1–2 sentences) · **Facts** or **Context** · **Acceptance criteria** (checkboxes, each checkable by running something) · **Out of scope** · **Notes for the implementer**. Refer to other tickets by ID (`CIT-79`).

The last section is `## Comments`: one `### <UTC time>` entry per comment, oldest first. Each review adds one entry: the result (passed, or the numbered problems sent back), the model and effort used, and what was checked.

## Finding tickets

From the repo root:

- Next free ID: `ls docs/tickets | grep -o '[0-9]*' | sort -n | tail -1` (then add 1)
- By status: `grep -l '^status: In Progress' docs/tickets/CIT-*.md`
- By milestone: `grep -l '^milestone: M1$' docs/tickets/CIT-*.md`
- A ticket's commits: `git log --oneline --grep 'CIT-112 '`
