# Progress

A progress bar for known progress ("1 / 100 sources") or an indeterminate task.

- **Built on:** `app/src/renderer/src/components/Progress.tsx` (Radix Progress).

- Provide `value`, `max`, `label`; `showValue={false}` hides the read-out.
- Omit `value` for indeterminate progress; the bar animates and hides the value read-out.
