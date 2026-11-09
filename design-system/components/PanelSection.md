# PanelSection

A titled group inside a Panel body: "Artifacts", "Notes", "2 sources".

- Provide `title` (or `label` for an untitled group that still needs an accessible name), an optional `action` (one ghost `sm` Button or one IconButton, pulled to the edge), and the content.
- Title: 13px, weight 600, `ink-muted`, sentence case. Title to content 12px.
- Consecutive sections are divided by a hairline with 16px above and below it, so sections never need extra margins.
- Put lists of rows directly inside; their rhythm comes from the rows. Show an EmptyState-style sentence ("Outputs you create will appear here") instead of hiding an empty section.

## Reference

- **Built on:** Tailwind token classes; no shadcn primitive.
