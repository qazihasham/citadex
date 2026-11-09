---
id: CIT-47
title: "DS · Rebuild Icon, Button, IconButton, Spinner and Tooltip on shadcn"
status: Done
labels: [Improvement, design-system, ui]
milestone: M1
parent: null
blocked_by: [CIT-46]
blocks: [CIT-48, CIT-49]
related: [CIT-50]
duplicate_of: null
created: 2026-11-08T20:11:40Z
started: 2026-11-08T20:22:33Z
completed: 2026-11-08T20:42:58Z
canceled: null
updated: 2026-11-08T20:42:58Z
---

# DS · Rebuild Icon, Button, IconButton, Spinner and Tooltip on shadcn

## Goal

Icons come from lucide, and Button, IconButton, Spinner and Tooltip are rebuilt on shadcn/Radix. Primary buttons lose their glow, and the Settings button shows a proper gear (ADR 0006).

## Facts

* Specs: `design-system/components/` Icon.md (lucide name table, 1.75px stroke), Button.md, IconButton.md, Spinner.md and Tooltip.md, plus `design-system/BRAND.md`. BRAND now says no shadow or glow on any button or control, and focus is a solid 2px `accent` ring 2px outside.
* shadcn primitives: `button` and `tooltip`. Spinner is a plain component.
* Tooltip motion, from the emil-design-eng rules: a short delay before the first tooltip, then instant for neighbouring ones (Radix `TooltipProvider` `delayDuration` and `skipDelayDuration`). 125ms ease-out from scale 0.97, and no clipping inside a SegmentedControl (it renders in a portal).

## Acceptance criteria

- [ ] `Icon` maps every Citadex name in Icon.md to its lucide icon at 1.75px stroke. Screens and components use `Icon` only, and the hand-drawn SVGs are removed.
- [ ] Button keeps its variants: primary, tonal, ghost, danger, sizes and loading. IconButton keeps its label-as-tooltip and pressed state. Both are built on shadcn `button`, with no `box-shadow` on any variant and the solid `accent` focus ring.
- [ ] Tooltip is built on Radix Tooltip, with the motion in Facts and reduced motion respected.
- [ ] Props stay the same, so the screens don't change. Tests assert behaviour and roles, and `npm run check` passes.
- [ ] These components' `cx-` rules are removed from `components.css`, and each spec's Reference gets a "Built on:" line.
- [ ] (Reviewer) The gallery and Settings show the gear icon, flat primary buttons and working tooltips.

## Out of scope

Other components.

## Comments

### 2026-11-08T20:42:57Z · Muhammad Hasham Qazi

**Review passed.** Model gpt-6-luna, effort high, one run plus one small fix. Commit `32b5353`.

* Icon maps every spec name to lucide at 1.75px. In the fix (Luna, medium, ephemeral), Spinner goes through `Icon` (new `loader` name), so only `Icon.tsx` imports lucide.
* Button and IconButton are built on shadcn `button` with `cva`, have no shadow, and use a solid `accent` focus outline. The fix also replaced `transition-all` with `transition`.
* Tooltip is built on Radix with a 400ms delay, 300ms skip delay and 125ms motion, and renders in a portal.
* `--shadow-primary` is removed. `main.tsx` no longer imports a stylesheet from TypeScript.
* `npm run check`: 119 passed.
* Visual check in the running app: flat primary button, lucide icons, the gear on the Settings button, and its tooltip shows.
