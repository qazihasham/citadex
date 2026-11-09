---
id: CIT-27
title: "M0 · 3- and 4-Host test scripts and an N-Host converter"
status: Done
labels: [Feature, pipeline, spike]
milestone: M0
parent: CIT-25
blocked_by: []
blocks: [CIT-34]
related: [CIT-22, CIT-26, CIT-43]
duplicate_of: null
created: 2026-11-08T11:57:11Z
started: 2026-11-08T12:04:17Z
completed: 2026-11-08T12:15:59Z
canceled: null
updated: 2026-11-08T12:15:59Z
---

# M0 · 3- and 4-Host test scripts and an N-Host converter

## Goal

Write test dialogues for 3 and 4 Hosts in which the Hosts call each other by name, and extend the dialogue converter from two Hosts to up to four. No GPU. Spec: CIT-25.

## Facts (checked by Claude on 2026-11-08)

* Today `spikes/src/dialogue.ts` has `DialogueTurn = { speaker: 'A' | 'B'; text }`, and `toVibeVoiceText` maps A/B to `Speaker 1:`/`Speaker 2:`, one line per turn. Used by `scripts/bakeoff-vibevoice.ts` and `src/bakeoff-moss.ts`; keep both working (MOSS is rejected but its code stays as a record).
* New shape: a turn names its Host by number (1–4). Keep reading the existing A/B scripts (A = Host 1, B = Host 2) so the committed two-Host scripts still load.
* **Names are placeholders** in the script text, written `{{host1}}`…`{{host4}}`, filled from a name list at conversion time. The Voice names aren't final yet (CIT-26's human gate), and in the app the names come from the Line-up.
* VibeVoice text format: one `Speaker N: text` line per turn, N = Host number (verified in CIT-22).
* Scripts, in the same JSON style as `spikes/voices/scripts/two-host-2min.json` (a fictional, harmless research topic; light fillers allowed):
  * `three-host-2min.json`: about 330 words.
  * `four-host-2min.json`: about 330 words.
  * `four-host-10min.json`: about 2,300 words (for the VRAM peak on a long script).
* Roles in the scripts follow the Predefined Roles: Host 1 Lead, Host 2 Curious co-host, Host 3 Skeptic, Host 4 Practitioner. Every Host speaks at least every few turns, and each Host is addressed by name at least twice.

## Acceptance criteria

- [ ] The converter accepts Hosts 1–4 and a name list, fills the placeholders, and outputs VibeVoice text; it rejects a turn with a Host number above the name list's length or above 4.
- [ ] Old A/B scripts still convert exactly as before (existing tests stay green).
- [ ] The three new scripts exist; a test checks each one's Host count, that each Host speaks, that each name placeholder appears at least twice, and its word count (±15%).
- [ ] `npx.cmd vitest run --reporter=dot` passes. Show the output.

## Out of scope

Rendering (the "Measure 2, 3 and 4 Hosts" ticket).

## Comments

### 2026-11-08T12:10:06Z · Muhammad Hasham Qazi

**Review round 1: sent back.** Implementer: Codex `gpt-6-luna`, effort `high`. Tests 107/107 pass, but:
1. Typecheck fails (`tests/dialogue.test.ts`: `['A','B'].includes(turn.speaker)` with numeric speakers).
2. Hosts say their own names in 19 turns (e.g. Host 1: "{{host1}}, what would you add?"). Needs a test that Host N never says {{hostN}}.
3. Scripts read as formulaic (hand-offs tacked on at the end of turns); Roles not clearly audible. Rewrite as natural conversation.

### 2026-11-08T12:15:58Z · Muhammad Hasham Qazi

**Review round 2: passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one fix round (resume). Typecheck clean; 110/110 tests pass (run by Claude outside the sandbox). Scripts: 3-Host 2 min 326 words, 4-Host 2 min 333 words, 4-Host 10 min 2,426 words; no Host says its own name (now tested), Roles audible, names used naturally. Commit in the next comment line.
