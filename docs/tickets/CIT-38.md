---
id: CIT-38
title: "M1 · Settings › Roles: delete, restore default and restore all"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-37]
blocks: [CIT-40]
related: [CIT-35]
duplicate_of: null
created: 2026-11-08T11:59:24Z
started: 2026-11-08T13:39:40Z
completed: 2026-11-08T13:51:46Z
canceled: null
updated: 2026-11-08T13:51:46Z
---

# M1 · Settings › Roles: delete, restore default and restore all

## Goal

Finish managing Roles: delete a Role, restore a Predefined Role to its default instructions, and Restore all defaults. Spec: CIT-25.

## Facts

* Each Predefined Role has a ⋯ menu: Edit, Restore default, Delete. A Role the owner made has Edit and Delete. A **Restore all defaults** action resets every Predefined Role and brings back deleted ones; it never touches the owner's own Roles.
* Deleting a Predefined Role soft-deletes it, so Restore all can bring it back. Deleting asks for confirmation (Dialog, CIT-35).
* Deleting a Role the Default Line-up uses is handled in its own ticket.

## Acceptance criteria

- [ ] Line-up module tests (real temporary database): delete a user Role; delete a Predefined Role; restore one Predefined Role's default; Restore all brings back deleted Predefined Roles with default text and leaves user Roles unchanged.
- [ ] Screen tests (fake bridge): the ⋯ menu shows the right actions per Role type; delete asks first; Restore all asks first and updates the list.
- [ ] `npm run check` passes. Claude checks the flow in the app.

## Comments

### 2026-11-08T13:51:45Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, plus one `--ephemeral` rename (effort `medium`): the Role field `isDefault` became `matchesDefaults` so it isn't confused with the glossary term Default Line-up.

The defaults now live in one exported `PREDEFINED_ROLES` constant, with a test that migration 2's seed equals it. Claude drove the live Electron app over DevTools: the Skeptic ⋯ menu shows Edit, a disabled Restore default (unchanged Role), separator, Delete; Delete asks first and hides the Role; Restore all defaults asks first ("Restore all defaults?") and brings Skeptic back in its original place. `npm run check` passes (typecheck, lint, 69/69 tests). Screenshot: `C:\Citadex\spike-work\settings-roles-menu-cit38.png`.

Minor, not blocking: `restoreAllDefaults` runs six updates without a transaction (the database module has no transaction helper yet).
