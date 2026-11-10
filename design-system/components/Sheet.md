# Sheet

The container for a focused task: a header with a tool icon and title, a scrolling body, and a footer with the usage meter and actions.

- Provide `title`, `icon` + `color` (the tool's AppIcon), the form as children, `footer`, and `onClose`.
- Header, body and footer share one inset: `dialog-inset` (20px), or `space-4` (16px) below `bp-compact` (the app's `compact:` variant, as today). The title is `dialog-title` (17px, 600), with `space-4` above and below it; the close button is an IconButton at `control-sm` (36px), pulled into the corner. Body sections sit `dialog-gap` (16px) apart; each has a `field-label`. The footer has `space-3` above and below its buttons. The sheet's radius is `dialog-radius`. Put side-by-side fields in a `cx-row-wrap` so they wrap instead of squeezing.
- Footer (Studio): one "Generate now" (`primary`, `md`) on the right; full-width when narrow. No "Generate later" and no GenerationEstimate (owner, 2026-11-10).
- Use inside a Dialog when it interrupts a page; inline for a side panel.
- Outside the Studio (Settings confirmations such as "Delete role?") a Sheet has no tool: leave out `icon` and `color`, keep the title, and use a footer of a ghost "Cancel" and the action Button (`danger` for destructive actions, otherwise `primary`).

## Reference

- **Built on:** shadcn dialog (`app/src/renderer/src/components/ui/dialog.tsx`).
