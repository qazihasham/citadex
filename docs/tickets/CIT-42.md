---
id: CIT-42
title: "M1 · Studio › Deep Dive Line-up picker"
status: Todo
labels: [Feature, data, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-39, CIT-41, CIT-81, CIT-116]
blocks: [CIT-85]
related: [CIT-54]
duplicate_of: null
created: 2026-11-08T11:59:54Z
started: null
completed: null
canceled: null
updated: 2026-11-09T19:52:00Z
---

# M1 · Studio › Deep Dive Line-up picker

## Goal

In the Studio's Deep Dive options, the owner sees the Line-up taken from the Default Line-up and can change it for this podcast only. Spec: CIT-25.

## Facts

* **Also blocked by M1 work not ticketed yet:** the Notebook screen and the Studio panel with Deep Dive options. Claude writes those tickets when M1's core is planned; this ticket stays in Backlog until then.
* Adding a Host pre-fills it from the Default Line-up slot, or the first unused Voice if that Voice is taken. Each HostRow's ⋯ menu has **Reset to default** (that slot's Voice and Role from the Default Line-up). Changes here never alter the Default Line-up. Disabled Host counts as in CIT-41.

## Acceptance criteria

- [ ] Line-up module tests: make a Line-up for a new podcast from the default; add-Host pre-fill and the first-unused-Voice rule; Reset to default for one Host.
- [ ] Screen tests (fake bridge): changing the Line-up in the Studio leaves Settings unchanged; Reset to default works; disabled counts show their reason.
- [ ] `npm run check` passes.

## Comments

### 2026-11-08T22:19:12Z · Muhammad Hasham Qazi

M1's core is now planned (spec CIT-54). This ticket is unblocked once CIT-81 (Studio panel and Deep Dive Sheet) is done; moved from Backlog to Todo with that as its blocker. Ignore the "not ticketed yet" note in the description.
