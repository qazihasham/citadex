# Using and growing Citadex Navy

Citadex Navy is this project's design system. It is a set of rules, component specs and reference code. The app's components are written fresh in the project's framework (not chosen yet) from these references. The system grows with the app: a new component gets its spec here before any screen uses it.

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

Once the framework is chosen, the first UI ticket sets up the foundations from the references:

1. Tokens: recreate `reference/tokens.css.md` as the app's global token stylesheet, with the same custom-property names.
2. Base and text styles: the zero-specificity base and the `cx-text-*` classes from `reference/citadex.css.md`.
3. A component library folder in the app (its location is decided with the framework). Each component is built there from its spec and reference, the first time a screen needs it.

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
