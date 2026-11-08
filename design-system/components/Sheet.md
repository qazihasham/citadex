# Sheet

The container for a focused task: a header with a tool icon and title, a scrolling body, and a footer with the usage meter and actions.

- Provide `title`, `icon` + `color` (the tool's AppIcon), the form as children, `footer`, and `onClose`.
- Header, body and footer share one inset: 24px, or 16px when the sheet is narrower than 560px. The title has 20px above and below it (16px narrow). Body sections sit 24px apart (20px narrow); each has a field label. Put side-by-side fields in a `cx-row-wrap` so they wrap instead of squeezing.
- Footer: GenerationEstimate on the left, "Generate later" (`ghost`) and "Generate now" (`primary`, `lg`) on the right; when narrow, the two buttons share a full-width row.
- Use inside a Dialog when it interrupts a page; inline for a side panel.
- Outside the Studio (Settings confirmations such as "Delete role?") a Sheet has no tool: leave out `icon` and `color`, keep the title, and use a footer of a ghost "Cancel" and the action Button (`danger` for destructive actions, otherwise `primary`).

## Reference

- **Built on:** shadcn dialog (`app/src/renderer/src/components/ui/dialog.tsx`).
