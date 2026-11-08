# AppBar

The sticky top bar: logo and product name, page tabs, then search and account actions on the right.

- Provide `title`, `href` for the logo link, `tabs`, `search` (a SearchField) and `end` (settings, plan badge, avatar).
- Wide (over 1024px): one row — brand, tabs, search, actions. Medium: brand, search and actions, with tabs on a second row. Compact (under 600px, `bp-compact`): brand and actions, then tabs (scrolling sideways), then a full-width search.
- It is translucent (`chrome`, 20px blur) so content scrolls visibly underneath; under reduced transparency it turns solid `bg`. Side padding respects the device's safe areas.

## Reference

Built on: semantic `<header>`, `<nav>` and anchor elements, with the brand `Logo` mark.
