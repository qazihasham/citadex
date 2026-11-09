---
id: CIT-28
title: "M1 · App scaffold: Electron + React + TypeScript window and a check command"
status: Done
labels: [Feature, ui]
milestone: M1
parent: CIT-25
blocked_by: []
blocks: [CIT-30, CIT-31, CIT-32, CIT-33]
related: []
duplicate_of: null
created: 2026-11-08T11:57:12Z
started: 2026-11-08T12:16:34Z
completed: 2026-11-08T12:27:38Z
canceled: null
updated: 2026-11-08T12:27:38Z
---

# M1 · App scaffold: Electron + React + TypeScript window and a check command

## Goal

Create the Citadex app: an Electron + React + TypeScript project that opens one window styled with the Citadex Navy tokens, with one `check` command (typecheck, lint, tests). Every later M1 ticket builds on it. `docs/adr/0004-electron-react-typescript.md`.

## Facts (checked by Claude on 2026-11-08 with `npm view`; all MIT unless noted)

* Location: `app/` at the repo root, its own `package.json`. The spikes in `spikes/` are separate and untouched.
* Tooling: **electron-vite 6.0.0** ([electron-vite.org](<http://electron-vite.org>), `main` / `preload` / `renderer` layout), **electron 45.2.3**, **vite 8.3.6**, **@vitejs/plugin-react 6.2.1**, **react / react-dom 19.3.1**, **TypeScript 6.0.3** (Apache-2.0; not 7.x, because typescript-eslint 8.72.1 needs TypeScript < 6.1), **vitest 5.1.0** + **jsdom 31.0.0** + **@testing-library/react 16.3.3** + **@testing-library/user-event 14.6.8**, **eslint 10.14.0** + **typescript-eslint 8.72.1**. Pin exact versions.
* Write the project files by hand instead of running the interactive scaffolder (`@quick-start/create-electron`).
* Electron security (AGENTS.md): `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, a strict Content-Security-Policy (no remote origins: the app is fully offline), and the preload exposes nothing yet beyond what the test needs.
* Styling: copy the tokens from `design-system/reference/tokens.css.md` into the renderer's global stylesheet as CSS custom properties, plus the base and text styles from `citadex.css.md` (cx- classes). Fonts are system fonts (`--font-sans`, BRAND.md); bundle no font files. The window shows the app name "Citadex Notebook" with the `cx-text-page-title` style on the `--bg` token background.
* `check` = typecheck (main, preload, renderer) + lint + `vitest run`. Scripts also include `dev` and `build`.
* AGENTS.md has a placeholder "Fill in once the project exists: install, dev, build and test commands". Fill it in with the real commands.
* Network is enabled for this ticket. npm needs `NODE_EXTRA_CA_CERTS=D:\Desktop\Local NotebookLM\models\_tools\ca-bundle-norton.pem` (Norton intercepts HTTPS). If `npm install` is blocked in the sandbox, say so and stop; Claude runs it.

## Acceptance criteria

- [ ] `cd app && npm run check` passes (typecheck, lint, tests).
- [ ] A renderer test (Testing Library) shows the app title rendered with the page-title text style.
- [ ] A main-process test checks the window options (`contextIsolation`, `sandbox`, `nodeIntegration`) through a small exported factory, not by launching Electron.
- [ ] `npm run build` succeeds. Claude launches `npm run dev` and checks the window opens.
- [ ] AGENTS.md lists the install, dev, build and check commands.

## Out of scope

Database and IPC (next ticket), any component or screen, packaging into an installer.

## Comments

### 2026-11-08T12:27:38Z · Muhammad Hasham Qazi

**Review: passed.** Implementer: Codex `gpt-6.1-sol`, effort `high` (escalated: foundation/architecture). Two runs: the first stopped at once because npm's cache in `%APPDATA%` is outside the sandbox (fixed by setting `npm_config_cache` to `C:/Citadex/npm-cache`); the second delivered.

Claude checked outside the sandbox: `npm run check` passes (typecheck, lint, 2/2 tests); `npm run build` passes; `npm run dev` opens the "Citadex Notebook" window on the navy background with the page-title style (screenshot checked). Two environment notes, no code change: the Electron binary had to be fetched with `node node_modules/electron/install.js` (the sandboxed install skipped it), and VS Code's `ELECTRON_RUN_AS_NODE=1` must be unset to launch from Claude's shell.

Security: contextIsolation, sandbox, no nodeIntegration, strict CSP (no remote origins; window.open and navigation denied). Later tickets must add `media-src` for Voice previews. Commit `32172d8`.
