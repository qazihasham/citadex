---
id: CIT-50
title: "DS · Rebuild Panel, PanelSection, ListRow, VoiceRow and HostRow on the new base"
status: Done
labels: [Improvement, design-system, ui]
milestone: M1
parent: null
blocked_by: [CIT-48]
blocks: [CIT-51]
related: [CIT-47]
duplicate_of: null
created: 2026-11-08T20:11:56Z
started: 2026-11-08T21:05:43Z
completed: 2026-11-08T21:19:19Z
canceled: null
updated: 2026-11-08T21:19:19Z
---

# DS · Rebuild Panel, PanelSection, ListRow, VoiceRow and HostRow on the new base

## Goal

The layout and row components move to Tailwind token classes. This fixes the owner's two visual bugs: the Voice library's curved dividers and the misaligned preview button in a Host row.

## Facts

* Specs: `design-system/components/` Panel.md, PanelSection.md, ListRow.md, VoiceRow.md and HostRow.md. VoiceRow and HostRow were updated on 2026-11-09:
  * **VoiceRow:** square, flush rows with straight dividers, like ListRow. The List clips its corners.
  * **HostRow:** the preview button is centred on the Select's control height, not aligned to its label.
* These components are compositions (no single shadcn primitive). They use the rebuilt Button, IconButton, Select and Menu from CIT-47 to CIT-49.
* Owner's screenshot (2026-11-09): each Voice row has its own rounded corners, so the lines between rows curve; the Roles list's lines are straight. The Host row's play button sits too low next to the Voice Select.

## Acceptance criteria

- [ ] Panel, PanelSection, List, ListRow, VoiceRow and HostRow are styled with token Tailwind classes, matching their specs.
- [ ] Voice rows have no radius of their own. The dividers are straight from edge to edge, and hover fills the full row width inside the List's rounded corners.
- [ ] The HostRow preview button is vertically centred on the Voice Select's control at every width, including the stacked layout below 30rem.
- [ ] Props stay the same. Tests assert behaviour and roles, and `npm run check` passes.
- [ ] These components' `cx-` rules are removed, and each spec's Reference gets a "Built on:" line.
- [ ] (Reviewer) A screenshot of Settings shows the straight Voice dividers and the aligned play button.

## Out of scope

Removing the remaining stylesheet (next ticket).

## Comments

### 2026-11-08T21:19:18Z · Muhammad Hasham Qazi

**Review passed.** Model gpt-6-luna, effort high, one run plus three small fixes (Luna, ephemeral) to the Select trigger. Commit `4ec570f`.

* **Voice library:** square rows with straight dividers inside the List's rounded corners (screenshot at 1100px). Fixes the owner's curved-lines bug.
* **HostRow:** the preview button sits in a `control-xl` box, centred on the Voice Select at 1100px and at 375px.
* **Select fix found while checking 375px:** long Voice names wrapped onto two centred lines and were cut off. Radix `Select.Value` drops `className`, so the label is now wrapped in its own `block min-w-0 truncate` span inside a `block min-w-0 flex-1 overflow-hidden` wrapper. The name now ends in "…" and the chevron stays put. There's a regression test.
* `npm run check`: 122 passed.
