# VerificationReport

The readable view of an Artifact's verification report (GROUNDING.md, point 9): how many units were checked, repaired and cut, and why. It sits under the transcript in the podcast view, closed by default.

- Provide `counts` (`{ units, factual, connective, citations, passed, repaired, cut }`) and `items`: the units that were repaired or cut, each `{ outcome: 'repaired' | 'cut', text, finalText?, reason, check }` where `check` is `deterministic` or `semantic`.
- Summary line, always shown: "48 units · 31 factual, 31 checked · 3 repaired · 2 cut". Zero counts still show ("0 cut"), because "nothing was cut" is part of the report.
- Opening it lists repaired units first, then cut units, in transcript order within each group.
  - Repaired: the original text struck through in `ink-subtle`, the text that shipped in `ink`, and the reason.
  - Cut: the cut text in `ink-subtle`, and the reason ("The number 18% isn't in the cited quote").
- Every item says which check caught it: "Number check" (deterministic) or "Meaning check" (semantic).
- An item whose evidence is the owner's own Note (a Note-Source) says "Your note" before its Source title, so evidence from the owner's writing is never mistaken for a paper.
- Optional item fields `sourceTitle` and `yourNote` supply the evidence label. When `sourceTitle` is present, show it on a `caption`, `ink-muted` line after the reason and check, prefixed with "Your note · " when `yourNote` is true. Omit this line when no Source title is supplied.
- **Not checked:** when the Artifact was made with grounding off (`checked: false`), the summary line reads "Not checked · claims were not compared with their Sources", with the unit and citation counts after it ("48 units · 31 factual · 31 citations"). There is nothing to open: no chevron, no groups, and the header is not a button.
- No status colours: the report is a record, not an alert. Outcomes read by icon and word.

## Reference

- **Built on:** `app/src/renderer/src/components/VerificationReport.tsx`; shadcn Collapsible (`collapsible`, Radix Collapsible); Icon from the app's components.
- **Markup:** `section aria-labelledby` its heading "Verification report". The summary line sits in the Collapsible trigger `button` (`aria-expanded`). Content: two `h4` group headings ("Repaired", "Cut") each followed by a `ul`; an empty group is left out. Repaired original text uses `del`, shipped text `ins` (with no underline).
- **Styles (tokens only):**
  - Container: `surface-1`, 1px `line` border, `radius-2xl`, padding `space-4` `space-5`.
  - Heading: `panel-title` in `ink`; summary under it in `meta`, `ink-muted`, tabular numerals; a `chevron-down` Icon at the end that turns 180° when open.
  - Group headings: `overline` style in `ink-muted`, `space-5` above, `space-2` below.
  - Item: a grid of a 20px icon (`edit` for repaired, `scissors` for cut, `ink-muted`) and the text; gap `space-3`; padding `space-3` 0; items divided by `line` hairlines. Text `body` size; reason and check name on the next line in `caption`, `ink-muted`, joined with " · ".
- **States:** hover on the trigger: `hover` wash over the header row. Focus: the solid 2px `accent` ring on the trigger.
- **Motion:** the chevron turns in 160ms `cx-ease-out`; the content appears with no height animation.
- **Keyboard and ARIA:** Enter or Space on the trigger opens and closes. Struck text is announced as "removed" and shipped text as "replaced with" via visually hidden prefixes, since `del`/`ins` aren't announced everywhere.
