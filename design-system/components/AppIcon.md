# AppIcon

A solid tile with a white icon: how a Studio tool or a notebook is recognised at a glance.

- Provide `icon`, `color` and `size` (`sm` 28px, `md` 48px default, `lg` 56px).
- Two colour families, never mixed:
  - **Tool hues** (`cobalt`, `indigo`, `berry`, `teal`, `brick`, `forest`, `amber`, `gold`, `slate`) belong to the interface: a Studio tool, its sheet header and every output it makes.
  - **Project hues** (`project-ruby`, `project-copper`, `project-bronze`, `project-moss`, `project-pine`, `project-ocean`, `project-violet`, `project-plum`, `project-wine`, `project-cocoa`) belong to your content. A notebook's AppIcon uses its project's token exactly; notebooks in one project share it and differ by icon. Notebooks outside a project use `project-none`.
- Project hues are deeper and quieter than tool hues, so a notebook never reads as a tool. No project hue is within reach of a tool hue, the primary blue or a status colour.
- `amber` and `gold` carry white icons (3:1 or better) but never white text.

## Reference

Built on: a semantic `<span>` and the shared `Icon` component; colour and size use fixed token class maps.
