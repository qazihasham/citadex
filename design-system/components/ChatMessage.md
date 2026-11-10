# ChatMessage

One turn in a Chat: the person's question, or Citadex's answer. An answer shows its steps while it is prepared, then the checked answer with a CitationChip after every factual unit.

- Provide `role` (`question` or `answer`) and, for an answer, `state` and `units`.
- `state`:
  - `waiting`: "Waiting for the podcast to finish its current step" (or the given `waitingFor` text), with a Spinner. Shown when the GPU is busy with another job.
  - `steps`: the steps in order, each `pending`, `running` or `done`: "Finding passages", "Writing", "Checking 12 claims". The running step has a Spinner; done steps a `check` Icon.
  - `done`: the answer.
  - `failed`: what went wrong in one sentence, plus a tonal "Try again" Button (`onRetry`).
- `units`: the checked answer, in order. Each is `{ text, citations }`; connective units have no citations. Units join into paragraphs as given (`paragraphBreak` on the unit that starts one).
- `removed` (optional): units that were cut because no Source supported them, each `{ text, reason }`. They show as a closed note at the end: "2 sentences removed: not supported by your Sources". Opening it lists each with its reason.
- `actions` (optional, `done` answers only): a row of small ghost Buttons under the answer, such as "Save to note". At most two; more go in a ⋯ Menu.
- Answers never show a sentence that didn't pass its checks. Nothing streams before checking finishes; the steps are what people watch.

## Reference

- **Built on:** Tailwind token classes; CitationChip, Spinner, Icon and Button from the app's components; shadcn Collapsible (`collapsible`, Radix Collapsible) for the removed-sentences note.
- **Markup:** `article` with `aria-label="Question"` or `aria-label="Answer"`. Question: a `p` in a bubble. Answer steps: an `ol` with one `li` per step. Answer: `p` paragraphs where each unit is a `span` followed by its chips. Removed note: a Collapsible trigger `button` with `aria-expanded`, and a `ul` of the removed units.
- **Styles (tokens only):**
  - Question: aligned to the end, max width 80% of the column, `surface-2` fill, `radius-xl`, padding `space-3` `space-4`, `body` text in `ink`.
  - Answer: full column width (the column stops at `measure`), no bubble, `body-lg` text (1.0625rem, 1.65) in `ink`. Paragraphs `space-4` apart. Chips follow their unit with a 4px gap before the first.
  - Steps: `label` size in `ink-muted`, one step per line, `space-2` apart, each led by a 16px Spinner (running), `check` Icon (done) or `pending` Icon (waiting its turn) in `ink-subtle`. The running step's text is `ink`.
  - Removed note: `space-4` above it, `meta` size in `ink-muted`, led by a `chevron-right` Icon that rotates 90° when open; the list in `ink-muted` with each reason after " · " in `ink-subtle`. Removed text never shows chips.
  - Turns sit `space-6` apart.
- **States:** focus on the removed note's trigger: the solid 2px `accent` ring. Hover on the trigger: text turns `ink`. Waiting and steps: the article is `aria-busy="true"`.
- **Motion:** a step moving to `done` swaps its Spinner for the check with a 160ms fade. The finished answer replaces the steps with a 200ms fade (opacity only, no movement, so the reader's eye stays put). The note's chevron rotates in 160ms `cx-ease-out`; the list appears with no height animation. Reduced motion: no fades.
- **Keyboard and ARIA:** the answer area has a polite live region that announces each step change and then "Answer ready, {n} citations" (not the whole text). The removed-note trigger is a `button`; Enter or Space toggles it.
- **Actions row:** `space-3` above it, `gap-2`, ghost `sm` Buttons with a 16px leading Icon. On pointer devices the row is always visible, never hover-only, so it's discoverable.
