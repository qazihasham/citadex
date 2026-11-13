# Using and growing Citadex Navy

Citadex Navy is this project's design system. It is a set of rules, component specs and reference code. The app's components are built on shadcn/ui and themed with these tokens, reproducing the look the specs and references describe. The system grows with the app: a new component gets its spec here before any screen uses it.

## Where things are

```
Local NotebookLM/
├── design-system/
│   ├── BRAND.md              ← source of truth: colour, type, spacing, layout, panels, motion, accessibility
│   ├── INSTALL.md            ← this file
│   ├── components/<Name>.md  ← one spec per component: purpose, props, rules
│   └── reference/            ← original implementation, saved as Markdown (read, never import)
│       ├── tokens.css.md     ← every token as CSS custom properties
│       ├── tokens.json.md    ← the same tokens as data, with usage notes
│       ├── citadex.css.md    ← base, text styles and every component style (cx- prefix)
│       ├── citadex.js.md     ← every component as a React 18 function
│       ├── citadex.umd.js.md ← same components as a UMD build (duplicate; read citadex.js.md)
│       ├── citadex.d.ts.md   ← props for every component
│       └── gallery.html.md   ← example usage of every component
├── .claude/skills/citadex-ui/SKILL.md   ← read by Claude Code and Codex before any UI work
├── AGENTS.md                 ← Codex's rules, including the design-system rules
└── CLAUDE.md                 ← Claude Code's rules, including the design-system rules
```

If `design-system/` is ever moved, update the paths in `AGENTS.md`, `CLAUDE.md` and `.claude/skills/citadex-ui/SKILL.md` in the same change.

## Bringing it into the app

The app (Electron + React + TypeScript, in `app/`) builds its components on shadcn/ui: Radix primitives, Tailwind v4 and lucide-react icons (ADR 0006).

- **Not part of the app UI:** `artifact-themes/` holds the looks of rendered videos and slide decks (Artifact themes, their `--at-*` tokens and the `Scene` spec). It is used only by the video and slide renderer, never imported into the app's interface styles.

1. Tokens: `reference/tokens.css.md` becomes the app's token stylesheet with the same custom-property names. The tokens are mapped onto shadcn's theme variables (`background`, `card`, `popover`, `primary`, `accent`, `border`, `ring`, `radius`…) and Tailwind's theme, so components use names like `bg-surface-1` and `p-4`. Dark is the only theme for now; more named themes come later as extra sets of token values.
2. Base and text styles: the base and the `cx-text-*` text styles from `reference/citadex.css.md`.
3. Components: shadcn primitives in `app/src/renderer/src/components/ui/`, the Citadex components built from them in `app/src/renderer/src/components/`. Screens import only from `components/index.ts`.

Fonts: nothing to load. The system uses each platform's system font, which also keeps the Electron app offline-friendly.

## How the two agents use it

| | Claude Code (planner, reviewer) | Codex (implementer) |
|---|---|---|
| Always-on rules | `CLAUDE.md` › Design system | `AGENTS.md` › UI and design system |
| On-demand detail | `citadex-ui` skill (`/citadex-ui`) | reads `.claude/skills/citadex-ui/SKILL.md` (named in `AGENTS.md`) |
| Missing component | `/emil-design-eng`, writes the spec, then tickets the build | `emil-design-eng` skill if it finds a gap mid-ticket |

The skill loads only for UI work, so the full rule set costs no context on other tasks.

## Growing the system

Every new screen or UI item starts from the design system:

1. List the components it needs and check each one in `components/`.
2. Use existing components wherever one fits, building them in the app's component library from their spec and reference if they are not built yet.
3. For anything missing, design it with the `emil-design-eng` skill, write its spec (with a Reference section) in `components/`, and only then build it and use it in the screen.

The full checklist is in `.claude/skills/citadex-ui/SKILL.md` › "Adding a component".
