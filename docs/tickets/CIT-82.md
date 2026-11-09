---
id: CIT-82
title: "M1 · Deep Dive script stage: claim ledger, script with the Line-up, grounded lines"
status: Todo
labels: [Feature, pipeline]
milestone: M1
parent: CIT-54
blocked_by: [CIT-13, CIT-64, CIT-77, CIT-78, CIT-81, CIT-122]
blocks: [CIT-83]
related: [CIT-43]
duplicate_of: null
created: 2026-11-08T22:18:49Z
started: null
completed: null
canceled: null
updated: 2026-11-08T22:18:50Z
---

# M1 · Deep Dive script stage: claim ledger, script with the Line-up, grounded lines

## What to build

The Deep Dive job's text stages, each persisted on disk:

1. **Claim ledger:** retrieve from the Studio's Source selection and build a ledger of claims with quotes.
2. **Script:** write a script for the chosen length that uses the Line-up snapshot. Hosts call each other by their Voice names, and Role instructions shape tone and focus but never override grounding. It opens with a short welcome ("Welcome to Citadex…").
3. **Grounding:** run every script line through the Grounding module. Factual lines cite, connective lines carry no facts, and failing lines are repaired or cut.

The output is a grounded script plus its verification report. This covers the script half of CIT-43.

## Acceptance criteria

- [ ] Tests with a fake LLM check that the prompt carries Host names and Role instructions (grounding rules placed above Role text), that the target length is respected within a tolerance, that lines are grounded, and that the stages resume.
- [ ] (Reviewer) A real 5-minute script from one golden-set paper, with its verification report showing zero unsupported claims shipped. Timing and VRAM are recorded.

## Comments

None.
