# HostRow

One Host in a Line-up: its label, a Voice choice with a preview button, a Role choice and a ⋯ menu. Build the Default Line-up in Settings and the Line-up picker in the Studio from HostRows.

- Provide `index` (1–4, shown as "Host 1"), `voices` (`{id, name, description, usedBy?}`, where `usedBy` is the number of another Host already using it), `voiceId` + `onVoiceChange`, `roles` (`{id, name}`), `roleId` + `onRoleChange`, `previewingId` + `onTogglePreview(id)` (any Voice's preview, from the button beside the picker or from inside its list), and optional `actions` (`{label, onSelect}`) for the ⋯ menu.
- The Voice choice is a [VoicePicker](VoicePicker.md) labelled "Voice"; the Role choice is a Select labelled "Role". A Voice another Host uses stays choosable, greyed, with "used by Host 3" at its row end; choosing it swaps the two Hosts' Voices. Every Voice in the open list has its own preview button, and closing the list stops a preview started there. Voice options read "Name · description" so people can choose without previewing every one.
- The preview button sits right of the Voice Select and plays the currently chosen Voice: "Play preview of Theo" / "Stop preview of Theo". The screen owns the single audio player, as with VoiceRow.
- The ⋯ menu appears only when `actions` is given (the Studio passes "Reset to default"; the Default Line-up passes none). Its label is "More actions for Host 1".
- HostRows sit flush in a list divided by `line` hairlines. The screen shows exactly as many rows as the Host count.

## Reference

- **Built on:** Tailwind token classes; no shadcn primitive.

- **Markup:** `div.cx-host` holding `div.cx-host__head` (`p.cx-host__t` "Host 1" and, if `actions`, the ⋯ IconButton opening a Menu) and `div.cx-host__fields` with two field groups: `div.cx-host__voice` (VoicePicker "Voice" + preview IconButton) and the Role Select.
- **Styles (tokens only):** `.cx-host{container-type:inline-size;display:flex;flex-direction:column;gap:var(--space-3);padding:var(--space-4)}`; `.cx-list > .cx-host+.cx-host{border-top:1px solid var(--line)}`; `.cx-host__head{display:flex;align-items:center;justify-content:space-between;min-height:var(--control-md)}`; `.cx-host__t{margin:0;font-size:.875rem;font-weight:600;color:var(--ink)}`; `.cx-host__fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--space-4)}`; `.cx-host__voice{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:var(--space-2)}`, with the preview IconButton centred on the Select's control (not its label): a `control-xl`-tall box that holds the 40px button centred (`display:grid;place-items:center;height:var(--control-xl)`); the Selects fill their column (`.cx-host .cx-select{width:100%}`); `@container (max-width: 30rem){.cx-host__fields{grid-template-columns:minmax(0,1fr)}}` so the fields stack in narrow places (a Studio panel, a phone) without depending on the window width.
- **States:** a Voice used by another Host is greyed but choosable (see VoicePicker). Previewing: the preview IconButton shows `stop` with `pressed` styling. Focus: Selects show the `accent` border and the solid 2px `accent` ring; IconButtons the `accent` ring. The ⋯ menu uses Menu's states.
- **Motion:** none of its own. Press scale on the IconButtons; the Menu's own entrance. Rows added or removed when the Host count changes appear and disappear without animation (a frequent, deliberate action).
- **Keyboard and ARIA:** Tab order is ⋯ (if any), Voice, preview, Role. Each Select has its visible label. The row is a `group` labelled by "Host 1". The preview button's label changes with state.
