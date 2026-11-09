# GenerationEstimate

> Not used for now: Studio sheets show no estimate (owner, 2026-11-10). Kept for reference.

Tells people, before they start, roughly how long a generation will take and how many tokens it will use.

- Provide `seconds` (and `secondsMax` for a range) and `tokens` (and `tokensMax`). Pass `calculating` while the estimate is being worked out, and an optional one-line `hint`.
- Times read in plain words ("About 2–4 min", "About 45 sec"); tokens are rounded ("~18.4k tokens"). Never show false precision.
- Lives at the left of every sheet footer, beside the Generate buttons. Recalculate as options change; the change is announced politely to screen readers.
