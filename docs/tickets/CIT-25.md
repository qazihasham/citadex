---
id: CIT-25
title: "M1 · Spec: multi-Host podcasts (Voice library, Roles, Line-ups)"
status: Done
labels: [Feature, pipeline, ui]
milestone: M1
parent: null
blocked_by: []
blocks: []
related: [CIT-22, CIT-54]
duplicate_of: null
created: 2026-11-08T11:45:13Z
started: null
completed: 2026-11-11T20:00:00Z
canceled: null
updated: 2026-11-11T20:00:00Z
---

# M1 · Spec: multi-Host podcasts (Voice library, Roles, Line-ups)

Spec from the grilling session of 2026-11-08. Terms are defined in `docs/GLOSSARY.md` (Podcasts section). Product rules: `docs/VISION.md`, `docs/ROADMAP.md` (M0 "More Hosts", M1 Studio and Settings checks). This spec is split into tickets; it isn't implemented as one.

## Problem Statement

A podcast made from my Sources always has the same two voices doing the same two jobs. I can't choose how many Hosts there are, what they sound like, or what each one does in the conversation. Without that, every podcast sounds alike, and I can't shape a discussion for my needs (for example, adding a Skeptic to push on a paper's limits).

## Solution

When I make a Deep Dive in the Studio, I choose a Line-up: 2 to 4 Hosts. For each Host I pick a Voice from a built-in Voice library, previewing each Voice first, and a Role that says what that Host does. Hosts call each other by their Voice's name. Settings holds my Default Line-up and my Roles: six Predefined Roles ship with recommended instructions, and I can edit them, add my own, delete them, and restore the defaults. If my machine can't run 3 or 4 Hosts, those counts are shown greyed out with the reason. Every podcast keeps a copy of the Line-up it was made with.

## User Stories

 1. As the owner, I want to choose 2, 3 or 4 Hosts for a Deep Dive, so that the conversation fits the material.
 2. As the owner, I want new podcasts to start at 2 Hosts, so that the common case needs no setup.
 3. As the owner, I want to pick a Voice for each Host from the Voice library, so that the podcast sounds the way I like.
 4. As the owner, I want to preview a Voice before I pick it, so that I know how it sounds.
 5. As the owner, I want every preview to say the same line with the Voice's own name, so that I can compare Voices fairly and learn their names.
 6. As the owner, I want previews to play instantly without the GPU, so that browsing Voices is quick even while a job runs.
 7. As the owner, I want each Voice to show a name and a one-line description, so that I can tell them apart without playing each one.
 8. As the owner, I want the Voice library to have 8 Voices (American women and men close to the ones I liked, plus one British woman and one British man), so that I have variety without clutter.
 9. As the owner, I want a Voice to be used at most once in a Line-up, so that Hosts never sound the same.
10. As the owner, I want the Hosts to call each other by name ("Maya, you saw this, right?"), so that the conversation sounds natural.
11. As the owner, I want the transcript to label each line with the Host's name, so that I can follow who said what.
12. As the owner, I want to give each Host a Role, so that each one has a clear job in the conversation.
13. As the owner, I want six Predefined Roles (Lead, Curious co-host, Skeptic, Practitioner, Connector, Summariser) with recommended instructions, so that good Line-ups are easy to build.
14. As the owner, I want to use the same Role for more than one Host, so that I can have, for example, two Curious co-hosts.
15. As the owner, I want a Roles screen in Settings listing all Roles, so that I can manage them in one place.
16. As the owner, I want to add my own Role with a name and instructions, so that I can shape Hosts for my field.
17. As the owner, I want to edit any Role's name and instructions, so that I can tune how Hosts behave.
18. As the owner, I want to delete a Role I don't use, so that the list stays short.
19. As the owner, I want a ⋯ menu on each Predefined Role with Restore default, so that I can undo my edits to it.
20. As the owner, I want a Restore all defaults action that resets the Predefined Roles and brings back deleted ones without touching my own Roles, so that I can recover the starting set safely.
21. As the owner, I want a live character counter on Role instructions that recommends about 300 characters but doesn't block longer text, so that I stay concise without being limited on a stronger machine.
22. As the owner, I want Role instructions never to override the grounding rules, so that no Role can make a Host invent facts.
23. As the owner, I want to be asked before deleting a Role that my Default Line-up uses, and have that Host fall back to its default Role, so that my Default Line-up never breaks.
24. As the owner, I want a Default Line-up in Settings (Host count plus a Voice and Role for all four slots), so that every podcast starts the way I like.
25. As the owner, I want the Default Line-up to start as Host 1 = Lead (design-B-2's Voice), Host 2 = Curious co-host (design-A-1's Voice), Host 3 = Skeptic, Host 4 = Practitioner, so that the defaults work out of the box.
26. As the owner, I want to change the Line-up for one podcast in the Studio without changing my Default Line-up, so that one-off experiments are cheap.
27. As the owner, I want a Host I add in the Studio to be pre-filled from the Default Line-up, with the first unused Voice if its default Voice is taken, so that adding a Host is one click.
28. As the owner, I want a ⋯ menu on each Host in the Studio with Reset to default, so that I can undo changes to one Host.
29. As the owner, I want Host counts my machine can't run shown greyed out with the reason (needed VRAM against available), so that I understand the limit instead of wondering where an option went.
30. As the owner, I want each podcast Artifact to keep a copy of its Line-up, Role instructions included, so that editing or deleting Roles later doesn't rewrite the record of past podcasts.
31. As the owner, I want the Line-up kept with the podcast to name the Voices used, so that later features (spoken answers in a Host's voice) can use them.
32. As an open-source user, I want the Host-count limit to come from measured VRAM numbers, so that the app doesn't offer counts that would crash my GPU.

## Implementation Decisions

* **Line-up module (new, deep, in the main process).** Owns the Voice library catalogue, Roles, the Default Line-up, resolving a podcast's Line-up, and the snapshot. Its small public interface covers: list Voices; list, add, edit and delete Roles; restore a Predefined Role; restore all; get and set the Default Line-up; make a Line-up for a new podcast (pre-fill, uniqueness, fallback); allowed Host counts for a machine; snapshot for an Artifact. The renderer reaches it only through the app's IPC bridge.
* **Voice library is static content shipped with the app:** per Voice an id, a fixed name, a one-line description, and a sample clip (WAV) used both as the preview and as the voice reference for VibeVoice. No GPU work to preview.
* **Roles are stored in the app database.** Predefined Roles carry a stable id and their default instructions ship with the app, so Restore default is a copy back. A deleted Predefined Role is soft-deleted, so Restore all can bring it back. User Roles have no default.
* **Role instructions:** recommended length about 300 characters, shown by a counter, not enforced. The script prompt puts the grounding rules after and above Role text, so grounding wins.
* **Host-count limit:** a table of measured peak VRAM for 2, 3 and 4 Hosts (from the M0 "More Hosts" spike) ships with the app. The first-run hardware check compares it against the machine's VRAM using the 10.5 GB-style headroom rule. Counts that don't fit are returned as disabled with a reason, never removed.
* **Podcast job (M1 pipeline):** the script stage receives Host names and Role instructions from the Line-up snapshot. The voicing stage maps Host N to VibeVoice `Speaker N` and passes the Voices' clips as `voice_samples` in Host order (verified in M0, CIT-22). The transcript labels lines with Host names.
* **Artifact record:** a podcast Artifact stores its Line-up snapshot (Host count; per Host: Voice id and name, Role name and instructions).
* **UI** is built from the Citadex Navy design system (`design-system/`). Existing components: SegmentedControl (Host count), Select (Voice, Role), Menu and IconButton (⋯), ListRow (Roles list), TextField multiline (instructions), Dialog (delete confirm), Tooltip (disabled reason), Button, Panel/PanelSection. **Gaps to spec before the screens:** a character counter with a soft limit on TextField; disabled options with a reason on SegmentedControl; a Voice row with preview play/stop; a Host row (Host label, Voice choice, Role choice, ⋯).

## Testing Decisions

* Good tests check behaviour through a public interface, not internals: given these Roles and this Default Line-up, what does the user get?
* **Seam 1, the Line-up module:** tested through its public interface against a real temporary database. Covers Role add/edit/delete, restore one, restore all (deleted Predefined Roles return, user Roles untouched), fallback on deleting a Role the Default Line-up uses, pre-fill and first-unused-Voice, Voice uniqueness, Roles repeating, allowed Host counts from the VRAM table, and the snapshot.
* **Seam 2, the podcast job:** run with a fake LLM and a fake voice engine. Checks that the script prompt has the names and Role instructions, `voice_samples` are in Host order, Host N becomes `Speaker N`, and the transcript uses names.
* **Seam 3, the UI:** screen-level component tests with a fake IPC bridge. Checks disabled Host counts with their reason, the soft counter, the ⋯ menus, and the delete confirmation. The owner's look check is a human gate.
* Prior art: `spikes/tests/` (vitest, pure-logic tests of argument builders and parsers). The app's test setup comes with the M1 scaffold.

## Out of Scope

* Designing a Voice from a description, cloning a Voice from a recording, renaming a Voice (all in `docs/BACKLOG.md`).
* Formats other than Deep Dive and their own default Line-ups (M3).
* Spoken answers in a Host's voice (backlog).
* The video Presenter's voice (M2).

## Further Notes

* The M0 work comes first: Voice library candidates and the owner's picks, then the 2-, 3- and 4-Host VRAM and distinctness test, which fills the Host-count table.
* Measured so far: two Hosts on VibeVoice 1.5B peak at 8.9 GB with the owner's clips (`docs/benchmarks/M0.md`). Longer clips raised the peak, so clip length is a lever if 4 Hosts runs tight.

## Comments

### 2026-11-11T20:00:00Z · Muhammad Hasham Qazi

Closed 2026-11-11 (owner OK): spec delivered. Voice library, Roles and Line-ups are built and accepted in M1.
