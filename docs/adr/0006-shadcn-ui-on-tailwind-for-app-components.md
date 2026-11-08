# shadcn/ui on Tailwind for the app's components

The app's UI components are built on shadcn/ui (Radix primitives, Tailwind v4 utility classes, lucide-react icons) instead of hand-written components with one `cx-` stylesheet. Decided with the owner on 2026-11-09.

The hand-built components kept needing behaviour that Radix already gets right. The Menu was clipped by its List (CIT-35) and the Tooltip by its SegmentedControl (CIT-33). Keyboard and focus handling had to be written by hand each time. The hand-drawn icons also looked uneven next to each other.

The Citadex Navy design system stays the source of truth. `design-system/BRAND.md`, the tokens and the component specs keep their rules. The tokens become shadcn's theme variables (background, card, popover, primary, accent, border, ring, radius) plus Tailwind theme values. Components may use only those theme names: a lint rule rejects raw colours and one-off pixel values. Tailwind's spacing steps are 4px, which matches the 4px grid.

**Trade-offs:**
- The 16 components already built are rebuilt. Each rebuilt spec's Reference gains a "Built on" line naming its shadcn/Radix primitive. Its token-based `cx-` styles stay, because they describe how the component looks. The other specs are built on shadcn when a screen first needs them.
- Where shadcn and Citadex use the same name for different things, the Citadex meaning wins. In Tailwind, `accent` is the Citadex periwinkle (focus and selection), and shadcn's highlight backgrounds use the Citadex `hover` colour instead.
- Radix adds small `<style>` tags while it runs. So the content security policy allows inline styles (`style-src 'self' 'unsafe-inline'`), while scripts stay `'self'` only. The risk is low for an offline app that loads no web content.
- Dark is the only theme for now and is always on. Tokens are laid out so more named themes (a light theme and others) can be added later by supplying another set of values, without touching components.
