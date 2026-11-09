# Toast

A brief confirmation that floats near the bottom of the screen after an action.

- Provide the message, optional `tone` (`danger`), `icon`, and `action` + `onAction` (for example "Undo").
- Position it yourself: centred, 96px above the bottom, `z-toast`. Dismiss after about 2.8s; pause while it is hovered.
- Use for confirmations of actions people just took ("Saved to notes"). Errors that need a decision belong in an Alert.

- **Built on:** the installed `radix-ui` Toast primitive, shared `Icon`, and `ToastProvider`/`useToast` (`app/src/renderer/src/components/Toast.tsx`).
