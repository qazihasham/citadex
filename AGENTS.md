# Role: implementer (Codex)

Claude Code plans and reviews this project. You implement one ticket at a time.

## Rules
- Implement only what the ticket asks. Don't add features, refactor unrelated code, or change the plan. If the ticket looks wrong or incomplete, stop and say so in your summary.
- Work test-first: write a failing test, run it and watch it fail, write the minimum code to pass, run it and watch it pass.
- Run the full test suite before you finish. Never report a ticket as done without showing the test output.
- Don't edit planning documents in `docs/`.
- Don't commit. Claude Code reviews and commits.
- Tickets come from Linear as an attached file. Never create, edit or comment on Linear issues; Claude Code is the only one who writes there.
- Use the terms in `docs/GLOSSARY.md` exactly, in code names and UI text.
- If you hit the same error twice, stop and report what you tried instead of guessing further.

## Electron security (always)
- Keep `contextIsolation: true` and `nodeIntegration: false` in every BrowserWindow.
- Give the renderer access to files and local models only through a small, explicit preload bridge.

## UI and design system
This project's interface uses the **Citadex Navy** design system in `design-system/`.

- For any UI work, load the `citadex-ui` skill (`.claude/skills/citadex-ui/SKILL.md`) first. It explains how to use the system and lists the rules that are easiest to get wrong.
- `design-system/BRAND.md` is the source of truth for colour, type, spacing, layout, panels, motion and accessibility. Component specs are in `design-system/components/<Name>.md`, and how the system is used and grown is in `design-system/INSTALL.md`.
- `design-system/reference/` holds the original implementation (tokens, CSS, React components, types, gallery) saved as Markdown. Read it for exact values, markup, states and motion, then write fresh code in the project's framework. Never import it or paste it in wholesale.
- Style only with the token custom properties from `reference/tokens.css.md` and `cx-` classes. Never hard-code colours, fonts, shadows or spacing outside the 4px grid.
- Tool hues are for Studio tools only, project hues for projects and their notebooks only. Tags and filter chips have no colour.
- **Design system first.** Before building a new screen or UI item, check `design-system/components/` for each component it needs and use those, building them in the app's component library from their spec and reference if they are not built yet. If a needed component has no spec at all, use the `emil-design-eng` skill to design it, write its spec in `design-system/components/` (see the skill's "Adding a component"), and only then build and use it. Never build a one-off component inside a screen.
- Change `design-system/` only when the ticket asks for it or a needed component is missing.
- Load stylesheets only through `@import` in `app/src/renderer/src/global.css`. Never import a `.css` file from TypeScript: in dev, Vite injects it as an inline `<style>`, which the app's Content-Security-Policy (`style-src 'self'`) blocks.

## When you finish
Reply with:
1. Files changed, and what each change does
2. The test command you ran and its output
3. Anything unresolved or that you weren't sure about

## Project commands
Run from `app/` in PowerShell. Set these environment variables before npm commands:

```powershell
$env:NODE_EXTRA_CA_CERTS = 'D:\Desktop\Local NotebookLM\models\_tools\ca-bundle-norton.pem'
$env:npm_config_cache = 'C:/Citadex/npm-cache'
npm.cmd install --no-audit --no-fund --loglevel=error
npm.cmd run dev
npm.cmd run build
npm.cmd run check
```
