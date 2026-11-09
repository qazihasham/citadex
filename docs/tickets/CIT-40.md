---
id: CIT-40
title: "M1 · Deleting a Role the Default Line-up uses"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-38, CIT-39]
blocks: []
related: []
duplicate_of: null
created: 2026-11-08T11:59:39Z
started: 2026-11-08T15:09:10Z
completed: 2026-11-08T15:18:48Z
canceled: null
updated: 2026-11-08T15:18:48Z
---

# M1 · Deleting a Role the Default Line-up uses

## Goal

When the owner deletes a Role the Default Line-up uses, Citadex names the Hosts that use it and, on yes, gives each affected slot a fallback Role before deleting, so the Default Line-up never points at a missing Role. Spec: CIT-25.

## Facts (decided by Claude on 2026-11-08)

* Fallback per affected slot (all four slots): the slot's own default Role (1 Lead, 2 Curious co-host, 3 Skeptic, 4 Practitioner) unless that's the Role being deleted or already deleted; else the first remaining Predefined Role in order; else the first user Role. Deleting the last remaining Role is refused ("Keep at least one Role: Hosts need one.").
* Fallbacks and the delete happen in one database transaction (new `transaction` helper, also used by Restore all).
* The delete confirmation adds a sentence naming the affected Hosts and their new Roles.

## Acceptance criteria

- [ ] Module tests for each fallback case, the last-Role refusal, unused Roles, and rollback.
- [ ] Screen tests: the confirmation names Hosts and new Roles; Cancel changes nothing; both sections refresh.
- [ ] `npm run check` passes. Claude checks the live app.

## Comments

### 2026-11-08T15:18:48Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6-luna`, effort `high`, one run, no fix rounds. `npm run check` passes (typecheck, lint, 112/112 tests). New `transaction` helper in the database module; deleting a Role (fallbacks + delete) and Restore all are now atomic.

Live check over DevTools: deleting Lead (used by Host 1, and Host 1's own default) shows "Host 1 uses this Role and will switch to Curious co-host." plus the Restore-all hint; after confirming, Host 1 shows Curious co-host and Lead disappears from Roles; Restore all brings Lead back (Line-up untouched, as specified). Claude then set Host 1 back to Lead in the dev database.
