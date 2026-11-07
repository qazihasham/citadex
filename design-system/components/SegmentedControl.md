# SegmentedControl

Picks one of two to four mutually exclusive values that sit side by side: length, difficulty, orientation.

- Provide `options` (`{value, label, badge?}`), `label` for screen readers, and `value`/`onChange` or `defaultValue`.
- The selected segment fills with `surface-3` and shows a check, so the choice reads without colour.
- Mark the default in its label ("Medium (Default)") only when people need to know it.
- More than four options or long labels: use OptionCards or a Select.
