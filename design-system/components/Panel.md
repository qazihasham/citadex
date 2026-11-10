# Panel

A side column beside the conversation: Sources on the left, Studio on the right. Build every new side panel from Panel and PanelSection so they share one structure.

- Props: `title`, `side` (`left` default, `right`), `width`, `actions` (up to two extra IconButtons), `onCollapse`, `footer`, and the content as children. Collapsed: `collapsed`, `onExpand` and `rail` (`[{icon, label, onClick}]`).
- Anatomy, top to bottom: header (56px minimum, `panel-title` text, actions and the collapse button at the end, a hairline under it) → scrolling body → optional footer pinned under a hairline.
- Inset: 16px on every side of header, body and footer. Icon buttons pull 8px into the corner; rows (SourceRow, OutputRow) extend into the inset so their hover fills the width while text stays on the inset line.
- Body rhythm: 16px between groups (a row of buttons, a ResearchBox, a list); rows inside a group sit flush. Group related content with PanelSection.
- Width: `panel-w` 360px by default, between `panel-min` 280px and `panel-max` 440px when resizable. Narrower than `panel-min`, collapse to the 56px rail instead of squeezing.
- Below 900px panels stack under the conversation at full width and never collapse to a rail.
- Both Notebook side panels collapse: Sources (rail: expand, then "Add sources") and Studio (rail: expand, then each Studio tool). The collapse button sits at the end of the header, uses `panel-left` / `panel-right` to match the side, and is labelled "Collapse Sources" / "Collapse Studio". The choice is remembered per panel.
- The Conversation panel (centre) has the same header (`panel-header`, `panel-title`, hairline) holding the Chat title, but no collapse button.

## Reference

- **Built on:** `app/src/renderer/src/components/Panel.tsx` using Tailwind token classes; no shadcn primitive.
- **Height and scrolling:** the outer Panel is a `flex h-full min-h-0 flex-col` section, filling a height-constrained parent. Its body is `flex min-h-0 flex-1 flex-col overflow-auto`, so a ResizableSplit can grow into the space below the header while ordinary content scrolls inside the body. Below the `panel-stack` breakpoint the Panel uses `h-auto` so stacked sections keep their natural height.
