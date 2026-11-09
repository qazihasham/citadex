---
id: CIT-30
title: "M1 · App database and typed IPC bridge"
status: Done
labels: [Feature, data]
milestone: M1
parent: CIT-25
blocked_by: [CIT-28]
blocks: [CIT-37]
related: []
duplicate_of: null
created: 2026-11-08T11:58:24Z
started: 2026-11-08T12:28:34Z
completed: 2026-11-08T12:37:13Z
canceled: null
updated: 2026-11-08T12:37:13Z
---

# M1 · App database and typed IPC bridge

## Goal

Give the app a local SQLite database in the main process, with migrations, and a typed bridge so screens can call main-process modules safely. Proven by one small round trip: a key-value app setting. Every data feature in M1 builds on it.

## Facts (checked by Claude on 2026-11-08)

* **Node's built-in** `node:sqlite` **(**`DatabaseSync`**), not** `better-sqlite3`: `docs/adr/0005-node-sqlite-for-the-app-database.md`. Verified in Electron 45.2.3 (Node 24.22.2, SQLite 3.53.4) with `loadExtension` available, and in the system Node 24.13.1 that runs the tests.
* Only one small database module touches `node:sqlite`.
* Migrations tracked with `PRAGMA user_version`; foreign keys on; WAL mode.
* Database file: `<userData>/citadex.db` (C:, `docs/adr/0003`); path injectable for tests.
* Bridge: one shared typed contract exposed as `window.citadex` via `contextBridge`; one `ipcMain.handle` per call; handler registration testable without Electron.
* First API: `settings.get(key)` / `settings.set(key, value)`.

## Acceptance criteria

- [ ] Database module tests (temporary file): migrations on fresh open; reopen is a no-op; foreign keys on.
- [ ] Settings module tests through its public interface (temporary database).
- [ ] Main-side handler test with a fake `ipcMain`.
- [ ] Renderer test with a fake `window.citadex`; a tiny dev-only readout in `App` shows a setting read through the bridge.
- [ ] `npm run check` passes. Claude launches the app and checks the round trip.

## Out of scope

Feature tables; choosing the storage root (M1 first-run ticket).

## Comments

### 2026-11-08T12:37:12Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6.1-sol`, effort `high` (escalated: sets the data/IPC pattern every feature reuses). One run, no fix rounds.

Claude checked outside the sandbox: `npm run check` passes (typecheck, lint, 13/13 tests); the live app shows "Setting check · Connected" through the bridge; the database is created at `%APPDATA%\citadex-notebook\citadex.db`. Design matches ADR 0005: only `database.ts` touches `node:sqlite`; migrations by `user_version`, WAL, foreign keys; handlers injectable and argument-checked; the renderer only sees the typed `window.citadex` API. Note for the search-store ticket: open with `allowExtension: true` when `sqlite-vec` arrives. Commit in the next line of the log.
