# AppBar

The sticky top bar: logo and product name, page tabs, then search and account actions on the right.

- Provide `title`, `href` for the logo link, `tabs`, `search` (a SearchField) and `end` (settings, plan badge, avatar).
- Wide (over 1024px): one row — brand, tabs, search, actions. Medium: brand, search and actions, with tabs on a second row. Compact (under 600px, `bp-compact`): brand and actions, then tabs (scrolling sideways), then a full-width search.
- **Queue button** (M2): in `end`, before Settings, an IconButton with the `queue` Icon, tooltip "Queue", accessible name "Queue, {n} Jobs" ("Queue" when empty). While Jobs are running, queued or paused it carries a count Badge (`badge` text, `surface-3` fill, `ink` text, `radius-pill`, at the button's top-end corner, inside its 40px box so nothing shifts); the count updates without animation. It toggles the Queue Sheet (Sheet, `side="end"`): pressing it while the Sheet is open closes it (owner, 2026-11-18). It sets `aria-expanded` and `aria-controls`, and shows the `surface-3` fill with an `ink` icon while the Sheet is open. It is always present, also when the Queue is empty, on every screen's app bar (Home, project, Notebook, Settings, Trash, Queue manager), built once in AppBar, never rebuilt inline.
- It is translucent (`chrome`, 20px blur) so content scrolls visibly underneath; under reduced transparency it turns solid `bg`. Side padding respects the device's safe areas.

## Reference

Built on: semantic `<header>`, `<nav>` and anchor elements, with the brand `Logo` mark.
