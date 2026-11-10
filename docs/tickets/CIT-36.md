---
id: CIT-36
title: "DS · VoiceRow and HostRow"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-31, CIT-33, CIT-35]
blocks: [CIT-39]
related: [CIT-34]
duplicate_of: null
created: 2026-11-08T11:58:52Z
started: 2026-11-08T13:20:08Z
completed: 2026-11-10T23:22:30Z
canceled: null
updated: 2026-11-10T23:22:30Z
---

# DS · VoiceRow and HostRow

## Goal

Build two new components from their specs: **VoiceRow** (preview button, Voice name, one-line description) and **HostRow** (Host label, Voice Select with a preview button, Role Select, optional ⋯ menu). The Voice library section, the Default Line-up and the Studio Line-up picker are made of them.

## Facts

* Specs written by Claude on 2026-11-08 with `/emil-design-eng`: `design-system/components/VoiceRow.md` and `HostRow.md` (each with a Reference section: markup, `cx-` styles from tokens, states, motion, keyboard and ARIA). Settings layout: `design-system/BRAND.md` › Using the components.
* Design choice: a native Select can't hold play buttons, so HostRow previews the chosen Voice with its own button, and the Settings "Voice library" section lists every Voice as a VoiceRow for auditioning. Unavailable Voices are disabled options with the reason in the text ("Jess · used by Host 3").
* New `stop` icon (spec in `design-system/components/Icon.md`).
* Built from: Select and Tooltip (CIT-33), IconButton (CIT-31), Menu for the ⋯ (CIT-35). Both components are controlled: the screen owns the single audio player and passes `playing` / `previewing`.

## Acceptance criteria

- [ ] Both components match their specs, including the container-query stacking in HostRow.
- [ ] VoiceRow: the button label and meta line change with `playing`; `onTogglePreview` fires on click, Enter and Space.
- [ ] HostRow: Voice and Role changes are reported; a Voice with `usedBy` is a disabled option with "· used by Host N"; the ⋯ menu shows only when `actions` is given and runs them; the row is a group labelled "Host N".
- [ ] Component tests for both. Added to the dev gallery. `npm run check` passes.

## Human gate

Owner looks at both in the gallery.

## Comments

### 2026-11-08T13:26:50Z · Muhammad Hasham Qazi

**Review: passed (code); owner look pending.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, plus one `--ephemeral` CSS fix (effort `medium`, ~12K tokens). Claude's browser check found HostRow had no horizontal inset (a gap in Claude's own spec): spec corrected to `padding: var(--space-4)` and CSS fixed. Checked: VoiceRow idle and playing (stop icon, "Playing preview"); HostRow with Voice "Name · description" options, used Voices disabled, preview button, Role Select, ⋯ only when actions are given; narrow HostRow stacks via the container query. `npm run check` passes (typecheck, lint, 44/44 tests). Screenshot: `C:\Citadex\spike-work\gallery-cit36.png`. Select now supports disabled options.

**Human gate:** owner looks at both in the gallery.

### 2026-11-10T23:22:30Z · Claude Code

**Done: the owner reviewed it (human gate passed, 2026-11-11).**
