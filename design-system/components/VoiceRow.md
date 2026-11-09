# VoiceRow

One Voice from the Voice library: a preview button, the Voice's name and its one-line description. Use it to list Voices so people can hear them. To choose a Voice for a Host, use HostRow, whose VoicePicker previews each Voice in its own list.

- Provide `voice` (`{id, name, description}`), `playing` and `onTogglePreview`. The screen owns the single audio player and passes `playing` to the row whose preview is on, so only one preview ever plays.
- The preview button's label says what it will do and names the Voice: "Play preview of Maya" / "Stop preview of Maya". While playing, the description line reads "Playing preview" so the state shows in words, not just the icon.
- Rows sit flush in a list divided by straight `line` hairlines, exactly like ListRow: square rows (no radius of their own), so the dividers run straight to the list's edges and the hover fill reaches the full width, clipped by the list's rounded corners.
- Previews are short local clips (about 7 seconds) and need no GPU. When a clip ends, the row returns to its idle state.

## Reference

- **Built on:** Tailwind token classes; no shadcn primitive.

- **Markup:** `div.cx-voice` (a grid) holding an IconButton (`icon="play"` idle, `icon="stop"` playing) and `div.cx-voice__body` with `p.cx-voice__t` (name) and `p.cx-voice__m` (description, or "Playing preview").
- **Styles (tokens only):** `.cx-voice{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:var(--space-3);min-height:3.5rem;padding:var(--space-2) var(--space-4) var(--space-2) var(--space-2);border-radius:0;transition:background-color 160ms ease}` (the List clips the first and last rows to its radius with `overflow:hidden`); `.cx-voice__t{margin:0;font-size:.875rem;font-weight:500;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`; `.cx-voice__m{margin:0;font-size:.75rem;color:var(--ink-subtle);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`; `.cx-list > .cx-voice+.cx-voice{border-top:1px solid var(--line)}`; `.cx-panel .cx-voice{margin:0 calc(var(--space-2) * -1)}`.
- **States:** hover (inside `@media (hover:hover) and (pointer:fine)`): `background: var(--hover)`. Playing: the IconButton shows `stop` with `pressed` styling (`surface-3`), the meta line reads "Playing preview" in `ink-muted`. Focus: the IconButton's `accent` ring.
- **Motion:** the play/stop swap is instant (people toggle previews often); the button keeps its 0.97 press scale. No other motion.
- **Icon:** needs a `stop` icon in the set (24px grid, 1.7px stroke, round joins): a 10×10 square with 2px corner radius, centred (`<rect x="7" y="7" width="10" height="10" rx="2"/>`).
- **Keyboard and ARIA:** the IconButton is the only control; Enter and Space toggle. Its `aria-label` changes with state (no `aria-pressed`, so the label isn't doubled). Starting a preview in another row stops this one; the screen moves no focus.
