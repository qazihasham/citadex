# Menu

A small floating list of actions or toggles anchored to its trigger.

- Provide `label`, `items` (`{label, icon?, onSelect?, checked?, shortcut?, danger?}`, `{type:'header', label}`, `{type:'separator'}`), and a trigger: `triggerIcon` (an IconButton) or `triggerLabel` (a tonal Button). `align: 'end'` for triggers at the right edge.
- It grows out of its trigger (180ms, ease-out) and closes on outside click, Escape or picking an action. Checkable rows stay open.
- Put destructive items last, after a separator, with `danger`.

## Reference

- **Built on:** shadcn dropdown-menu (`app/src/renderer/src/components/ui/dropdown-menu.tsx`).
