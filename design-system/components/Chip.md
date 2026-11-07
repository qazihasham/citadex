# Chip

A compact toggle or quick action: prompt ideas, filters, source types.

- Provide a short label, optional `icon`, `selected` (makes it a toggle), `count` and `shape` (`pill`, `outline`, `add`).
- Prompt-idea chips show `plus` and switch to `check` when selected, so the state is visible without colour.
- Filter chips are colourless: the label and count carry the meaning. Built-in filters (All, Research) and the person's custom tags look the same. End the row with an `add` chip ("New tag", dashed outline) when people can create tags.
- `outline` + `pill` is for source-type pickers ("Upload files", "Websites").
- Keep labels to three words.
