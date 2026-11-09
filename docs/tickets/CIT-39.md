---
id: CIT-39
title: "M1 · Settings › Default Line-up and Voice library, with previews"
status: Done
labels: [Feature, data, ui]
milestone: M1
parent: CIT-25
blocked_by: [CIT-29, CIT-36, CIT-37]
blocks: [CIT-40, CIT-41, CIT-42, CIT-43]
related: [CIT-31, CIT-33, CIT-44, CIT-116, CIT-117]
duplicate_of: null
created: 2026-11-08T11:59:25Z
started: 2026-11-08T14:50:21Z
completed: 2026-11-09T19:52:00Z
canceled: null
updated: 2026-11-09T19:52:00Z
---

# M1 · Settings › Default Line-up and Voice library, with previews

## Goal

Ship the Voice library in the app and add two Settings sections: **Default Line-up** (Host count 2–4; per Host slot a Voice with preview and a Role) and **Voice library** (every Voice with its preview). Spec: CIT-25.

## Facts (decided by Claude on 2026-11-08)

* The library (`catalogue.json` + reference and preview clips for 7 Voices, about 8 MB) is copied into `app/resources/voices/` and committed.
* Audio is served to the sandboxed renderer by a custom scheme `citadex-media://voices/<id>/preview.wav` that only serves `.wav` files inside that folder; the CSP gains `media-src citadex-media:`.
* Line-up module: `listVoices`, `getDefaultLineUp`, `setDefaultHostCount`, `setDefaultHost`. Seed: 2 Hosts; slots Theo/Lead, Maya/Curious co-host, Ethan/Skeptic, Isla/Practitioner.
* A Voice is used at most once across all four slots; choosing a Voice another slot holds **swaps** them. Roles may repeat. Changes save as they're made.
* One audio player for the whole Settings screen: one preview at a time.

## Acceptance criteria

- [ ] Line-up module, protocol path-check, handler and screen tests as listed in the delegated ticket file.
- [ ] `npm run check` passes. Claude runs the app and plays a real preview.

## Human gate

Owner looks at the Default Line-up and Voice library sections and plays previews.

## Comments

### 2026-11-08T12:40:24Z · Muhammad Hasham Qazi

Scope note (Claude, 2026-11-08, from the VoiceRow/HostRow design): this ticket also adds the Settings **Voice library** section listing all eight Voices as VoiceRows with previews, since HostRow's native Voice Select can't hold play buttons. Layout: `design-system/BRAND.md` › Using the components › Settings.

### 2026-11-08T15:08:38Z · Muhammad Hasham Qazi

**Review: passed (code); owner look pending.** Implementer: Codex `gpt-6.1-sol`, effort `high` (escalated: file protocol and slot-swap rule), one run, no fix rounds. `npm run check` passes (typecheck, lint, 101/101 tests); build passes.

Security review of `citadex-media`: the URL must match `^citadex-media://voices/[a-z0-9-]+/[a-z0-9-]+\.wav$` before resolving, so traversal or encoded paths can't match; non-matching requests get 404. CSP only adds `media-src citadex-media:` (a `fetch` to the scheme is blocked by `connect-src`, as intended).

Live app over DevTools: Settings shows Default Line-up (Hosts 2 / 3 / 4, two HostRows), Voice library (7 VoiceRows) and Roles. Isla's preview really plays (currentTime 1.96 of 8.00 s, no media error); starting Theo's switches the one shared audio element, so only one preview plays. The swap is one SQL `UPDATE` (no unique index; the rule lives in the module and is tested). Screenshot: `C:\Citadex\spike-work\settings-lineup-cit39.png`.

Carried into CIT-41: the Host-count control needs a visible "Hosts" label (it's only `aria-label` now).

**Human gate:** owner opens Settings and plays previews.

### 2026-11-09T19:52:00Z · Muhammad Hasham Qazi

**Owner's look (2026-11-10): passed, with changes.** The owner said it looks good, and asked for three changes, ticketed as CIT-116 (VoicePicker component) and CIT-117 (Settings):
1. Remove the Voice library section.
2. Put a preview button on each Voice in the Host's Voice dropdown, and stop the preview when the dropdown closes.
3. Let a Voice used by another Host be chosen (still greyed with "used by Host N"), swapping the two.
