---
id: CIT-37
title: "M1 · Settings › Roles: list, add and edit"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-30, CIT-31, CIT-32, CIT-35]
blocks: [CIT-38, CIT-39]
related: []
duplicate_of: null
created: 2026-11-08T11:59:09Z
started: 2026-11-08T13:27:03Z
completed: 2026-11-10T23:22:30Z
canceled: null
updated: 2026-11-10T23:22:30Z
---

# M1 · Settings › Roles: list, add and edit

## Goal

The first vertical slice of the Line-up module: a Settings screen with a Roles section where the owner sees the six Predefined Roles and can add and edit Roles. Spec: CIT-25 (seam 1 and seam 3).

## Facts

* Predefined Roles and their default instructions (Claude writes the final wording, one or two sentences each, into the ticket before delegating): Lead, Curious co-host, Skeptic, Practitioner, Connector, Summariser. Terms: `docs/GLOSSARY.md` (Role, Predefined Role, Role instructions).
* Starts the **Line-up module** in the main process (deep module, small public interface), reached from the renderer only through the IPC bridge (CIT-30). Roles are stored in the app database; Predefined Roles have stable ids.
* UI from the design system only: Panel/PanelSection, Button, IconButton (CIT-31), TextField with the soft counter (CIT-32), ListRow (CIT-35). Recommended instructions length about 300 characters, never enforced.

## Acceptance criteria

- [ ] Line-up module tests (real temporary database): first start seeds the six Predefined Roles; add a Role; edit a Role's name and instructions; names can't be empty; instructions longer than 300 characters are saved.
- [ ] Screen tests (fake bridge): the list shows all Roles; Add and Edit open a form with the soft counter; saving updates the list.
- [ ] The app opens Settings from the main window, and Settings has a Roles section.
- [ ] `npm run check` passes. Claude launches the app to check the flow.

## Human gate

Owner looks at the Roles screen.

## Comments

### 2026-11-08T13:20:52Z · Muhammad Hasham Qazi

Predefined Role wording decided by Claude (2026-11-08), shipped exactly (ids · names · default instructions):
- `lead` · Lead · "Guide the conversation: introduce the topic, explain the main ideas from the Sources in plain language, and bring the discussion back on track when it drifts."
- `curious-co-host` · Curious co-host · "Ask the questions a smart listener new to the topic would ask, react naturally, and ask for an example or a simpler explanation when something gets dense."
- `skeptic` · Skeptic · "Ask how strong the evidence is: sample sizes, methods, limits and what the Sources don't show. Push back politely, and accept a good answer."
- `practitioner` · Practitioner · "Connect the ideas to practice: how they could be used, by whom, and what it would take. Keep every suggestion tied to what the Sources actually report."
- `connector` · Connector · "Link ideas across Sources and to earlier points in the conversation, and say where findings agree, differ or build on each other."
- `summariser` · Summariser · "At turning points and at the end, recap the key points in a few clear sentences so listeners can follow and remember them."

Screen: Settings opened from a top-right Settings IconButton; Roles section = List of ListRows + tonal "Add role"; add/edit in a Dialog (Sheet without tool icon) with Name and Instructions (soft counter, 300 recommended).

### 2026-11-08T13:39:22Z · Muhammad Hasham Qazi

**Review: passed (code); owner look pending.** Implementer: Codex `gpt-6.1-sol`, effort `high` (escalated: first slice of the Line-up module), one run, no fix rounds. `npm run check` passes (typecheck, lint, 60/60 tests).

Claude ran the real Electron app over DevTools: Settings opens from the top-right Settings button; the six Predefined Roles show in order with the exact default text; "Add role" opens a Dialog (Sheet without tool icon) with Name and Instructions; 332 characters show "332 / 300 · Longer than recommended" and are kept. Screenshots: `C:\Citadex\spike-work\settings-roles-cit37.png`, `settings-add-role-cit37.png`.

Design note carried into CIT-38: the default instructions live only in the SQL migration; CIT-38 moves them into one exported constant in the Line-up module (needed for Restore default) with a test that the seed matches it.

**Human gate:** owner looks at the Roles screen.

### 2026-11-10T23:22:30Z · Claude Code

**Done: the owner reviewed it (human gate passed, 2026-11-11).**
