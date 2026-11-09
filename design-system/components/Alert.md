# Alert

An inline message about the state of a page or task: info, success, warning or danger.

- **Built on:** app component library (`app/src/renderer/src/components/Alert.tsx`).

- Provide `tone`, a short `title`, the explanation as children, and optional `action` (a Button) and `onDismiss`.
- Every tone has its own icon, so the message is clear without colour.
- Warning and danger are announced immediately (`role="alert"`); info and success politely.
- Say what happened and what to do next in one or two sentences.
