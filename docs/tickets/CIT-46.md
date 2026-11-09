---
id: CIT-46
title: "DS · Set up Tailwind v4 and shadcn/ui with the Citadex theme"
status: Done
labels: [Feature, design-system, ui]
milestone: M1
parent: null
blocked_by: []
blocks: [CIT-47]
related: [CIT-51]
duplicate_of: null
created: 2026-11-08T20:11:15Z
started: 2026-11-08T20:12:37Z
completed: 2026-11-08T20:22:01Z
canceled: null
updated: 2026-11-08T21:41:57Z
---

# DS · Set up Tailwind v4 and shadcn/ui with the Citadex theme

## Goal

The app can use shadcn/ui components themed with the Citadex Navy tokens. This is the foundation for rebuilding the app's components (ADR 0006). No component changes in this ticket.

## Facts (looked up 2026-11-09, all permissive licences)

* Runtime packages: `tailwindcss` 4.3.5, `@tailwindcss/vite` 4.3.5 (peer vite ^8 OK), `radix-ui` 1.8.1, `lucide-react` 1.70.0 (ISC), `class-variance-authority` 0.7.1 (Apache-2.0), `clsx` 2.1.1, `tailwind-merge` 3.7.0, `tw-animate-css` 1.4.0.
* Dev packages: `eslint-plugin-better-tailwindcss` 4.10.0 (eslint ^10 OK). The `shadcn` CLI is 4.23.0, run through `npx`.
* Decisions:
  * **Theme:** dark only, always on. Tokens sit under `:root` and `[data-theme="dark"]`, and `<html data-theme="dark">` is set, so more named themes can be added later.
  * **Name collisions:** where shadcn and Citadex share a name, the Citadex meaning wins. The theme mapping:

    | shadcn theme variable | Citadex token |
    | -- | -- |
    | background | `bg` |
    | foreground | `ink` |
    | card | `surface-1` |
    | popover | `surface-3` |
    | primary / primary-foreground | `primary` / `on-primary` |
    | muted-foreground | `ink-muted` |
    | border | `line` |
    | input | `line-strong` |
    | ring | `accent` |
    | destructive | `danger` |
    | radius | `radius-md` |

    In Tailwind, `accent` is the Citadex periwinkle, and shadcn's highlight background is the Citadex `hover` colour.
  * **Content-Security-Policy:** `style-src 'self' 'unsafe-inline'`, because Radix injects `<style>` tags. Scripts stay `'self'` only.

## Acceptance criteria

- [ ] Tailwind runs through the electron-vite renderer, and `global.css` imports it. The `@/` alias points at the renderer `src`, and `components.json` places shadcn components in `src/components/ui`, with `cn()` in `src/lib/utils.ts`.
- [ ] Tailwind classes exist for every Citadex colour, radius and shadow token: for example `bg-surface-2`, `text-ink-muted`, `border-line-strong`, `rounded-2xl`, `shadow-pop`, `bg-hover`. The shadcn theme variables are mapped as in Facts. Spacing uses Tailwind's 4px steps.
- [ ] Lint fails on Tailwind arbitrary values (`bg-[#123456]`, `p-[13px]`). Show this in the result by linting a temporary file, and don't commit that file.
- [ ] The Content-Security-Policy is updated as in Facts.
- [ ] `npm run check` passes, and `cn()` has a unit test.
- [ ] (Reviewer) Settings and the `?view=gallery` gallery look the same as before. Tailwind's base reset mustn't break the existing `cx-` components.

## Out of scope

Rebuilding any component. Light and other themes.

## Comments

### 2026-11-08T20:22:00Z · Muhammad Hasham Qazi

**Review passed.** Model gpt-6-luna, effort high, one run plus one small fix. Commit `183d61e`.

* Pinned packages installed. Tailwind runs through electron-vite, the `@/` alias works, and `components.json` and `cn()` (with a test) are in place.
* The token theme is mapped, including the shadcn aliases. In the fix (Luna, medium, ephemeral), `--color-*: initial` removes Tailwind's default palette, so only Citadex colours exist.
* Lint rejects arbitrary values (Codex's demo: 2 errors, exit 1).
* Content-Security-Policy: `style-src 'self' 'unsafe-inline'`, and `data-theme="dark"` is set.
* `npm run check`: 119 tests passed; the build passes.
* Visual check in the running app: the gallery and Settings look the same as before, with no regressions from Tailwind's base reset.
* Note for CIT-47: `--shadow-primary` is still in the app's tokens and is used by the old Button. Remove it when Button is rebuilt.
