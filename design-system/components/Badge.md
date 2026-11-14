# Badge

A short, non-interactive label that marks something as new, beta, a plan tier or a status.

- **Built on:** `app/src/renderer/src/components/Badge.tsx`.

- Provide `tone` and one or two words as children.
- `new` ("New!") flags a feature for a release cycle; remove it afterwards. `beta` marks experimental options. `plus` names the plan.
- Status tones (`success`, `warning`, `danger`, `info`) always sit next to text that says the same thing; never rely on the colour alone.
- `count` (M2) is a number on a button, such as the AppBar Queue button: `surface-3` fill, `ink` text, `badge` text, `radius-pill`. It is decorative (`aria-hidden`); the button's name carries the number.
- At most one badge per control.
