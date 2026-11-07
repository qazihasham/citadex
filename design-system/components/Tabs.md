# Tabs

Top-level filters for a page: All, My notebooks, Discover, Collections.

- Provide `items` (`{value, label, icon?}`), `label`, and `value`/`onChange` or `defaultValue`.
- Name tabs for their contents. Keep the active one visible; never hide it in overflow.
- Switching tabs never animates the content; it swaps instantly.
