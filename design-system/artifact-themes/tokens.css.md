# Artifact theme tokens (CSS)

**Only for videos and slide decks.** These themes style the Artifacts Citadex renders (video scenes and slide pages). They are never used in the app's own interface, and the app UI's tokens (`../reference/tokens.css.md`) are never used inside a video or slide.

Shared `--at-*` values sit on `[data-artifact-theme]`; each theme block sets its colours, fonts, title size and frame shape; `[data-aspect="portrait"]` holds portrait overrides. Rules: `README.md`. Structured data with usage notes: `tokens.json.md`.

```css
/* Artifact themes: how videos and slide decks look. Not the app UI's Theme.
   Shared values sit on [data-artifact-theme]; each theme sets its own colours, fonts, title size and frame shape.
   Components use only --at-* names. Canvas units: 1920x1080 landscape, 1080x1920 portrait. */
[data-artifact-theme] {
  --at-laser: #E5322D;
  --at-laser-halo: rgba(229,50,45,0.28);
  --at-source-matte: #000000;
  --at-source-highlight: rgba(255,214,64,0.45);
  --at-text-bullet: 40px;
  --at-text-caption: 26px;
  --at-text-kicker: 28px;
  --at-text-hero: 104px;
  --at-text-statement: 64px;
  --at-text-quote: 52px;
  --at-text-number: 160px;
  --at-text-number-row: 104px;
  --at-text-divider: 200px;
  --at-text-label: 32px;
  --at-measure-centred: 1400px;
  --at-gap-item: 32px;
  --at-pad-card: 40px;
  --at-font-code: "JetBrains Mono", ui-monospace, monospace;
  --at-text-code: 30px;
  --at-text-code-min: 24px;
  --at-leading-code: 1.25;
  --at-leading-title: 1.1;
  --at-leading-body: 1.35;
  --at-weight-body: 400;
  --at-weight-strong: 700;
  --at-safe-x: 112px;
  --at-safe-y: 96px;
  --at-gap-title: 48px;
  --at-gap-bullet: 28px;
  --at-gap-column: 64px;
  --at-bullet-indent: 44px;
  --at-stroke: 6px;
  --at-radius-round: 9999px;
  --at-laser-size: 20px;
  --at-emphasis-size: 120px;
  --at-emphasis-clearance: 16px;
  --at-ease-enter: cubic-bezier(.23,1,.32,1);
  --at-ease-move: cubic-bezier(.65,0,.35,1);
  --at-ease-fade: ease;
  --at-dur-bullet: 280ms;
  --at-stagger: 60ms;
  --at-dur-crossfade: 300ms;
  --at-dur-push: 340ms;
  --at-dur-wipe: 340ms;
  --at-dur-laser-move: 450ms;
  --at-dur-laser-fade: 150ms;
  --at-dur-emphasis: 260ms;
  --at-dur-emphasis-hold: 900ms;
  --at-dur-emphasis-out: 180ms;
  --at-dur-highlight: 400ms;
  --at-dur-reveal: 900ms;
  --at-dur-whoosh: 450ms;
  --at-whoosh-gain: -24dB;
  --at-gap-pause: 300ms;
}
[data-artifact-theme][data-aspect="portrait"] {
  --at-text-hero: 88px;
  --at-text-statement: 56px;
  --at-text-quote: 46px;
  --at-text-number: 128px;
  --at-text-number-row: 88px;
  --at-text-divider: 160px;
  --at-text-label: 30px;
  --at-measure-centred: 880px;
  --at-gap-item: 24px;
  --at-pad-card: 32px;
  --at-text-code: 30px;
  --at-text-code-min: 24px;
  --at-text-bullet: 40px;
  --at-text-caption: 26px;
  --at-text-kicker: 28px;
  --at-safe-x: 80px;
  --at-safe-y: 128px;
  --at-gap-title: 40px;
  --at-gap-bullet: 24px;
  --at-gap-column: 48px;
}
/* Paper: Calm warm paper, dark ink, a hand-lettered title font. The first theme (called Whiteboard until 2026-11-14). */
[data-artifact-theme="paper"] {
  --at-paper: #FBFAF7;
  --at-paper-shade: #F2F0EA;
  --at-ink: #1F2430;
  --at-ink-muted: #5B6272;
  --at-line: #D9D5CB;
  --at-accent: #2F6FDB;
  --at-accent-2: #D9483B;
  --at-accent-3: #2E9E6A;
  --at-accent-4: #E3A21A;
  --at-highlight: rgba(255,214,64,0.45);
  --at-frame-shadow: 0 8px 24px rgba(31,36,48,0.08);
  --at-font-display: "Kalam", "Atkinson Hyperlegible Next", sans-serif;
  --at-font-body: "Atkinson Hyperlegible Next", system-ui, sans-serif;
  --at-text-title: 72px;
  --at-weight-title: 700;
  --at-radius-frame: 20px;
}
[data-artifact-theme="paper"][data-aspect="portrait"] {
  --at-text-title: 60px;
}
/* Vivid: More colour: a soft sky-tinted background, saturated friendly accents, rounded fonts. */
[data-artifact-theme="vivid"] {
  --at-paper: #EAF4FF;
  --at-paper-shade: #D8EAFB;
  --at-ink: #14213D;
  --at-ink-muted: #3D4C6B;
  --at-line: #BFD3EA;
  --at-accent: #E0464C;
  --at-accent-2: #2457D6;
  --at-accent-3: #10B981;
  --at-accent-4: #F59E0B;
  --at-highlight: rgba(255,214,64,0.5);
  --at-frame-shadow: 0 10px 28px rgba(20,33,61,0.12);
  --at-font-display: "Fredoka", "Nunito", sans-serif;
  --at-font-body: "Nunito", system-ui, sans-serif;
  --at-text-title: 76px;
  --at-weight-title: 600;
  --at-radius-frame: 28px;
}
[data-artifact-theme="vivid"][data-aspect="portrait"] {
  --at-text-title: 64px;
}
/* Bold: Energetic: big geometric sans-serif titles, bright violet and pink accents, playful shapes. */
[data-artifact-theme="bold"] {
  --at-paper: #F5F3FF;
  --at-paper-shade: #EDE9FE;
  --at-ink: #111827;
  --at-ink-muted: #4B5563;
  --at-line: #DDD6FE;
  --at-accent: #7C3AED;
  --at-accent-2: #DB2777;
  --at-accent-3: #06B6D4;
  --at-accent-4: #F97316;
  --at-highlight: rgba(250,204,21,0.45);
  --at-frame-shadow: 0 12px 32px rgba(76,29,149,0.14);
  --at-font-display: "Space Grotesk", "Inter", sans-serif;
  --at-font-body: "Inter", system-ui, sans-serif;
  --at-text-title: 84px;
  --at-weight-title: 700;
  --at-radius-frame: 24px;
}
[data-artifact-theme="bold"][data-aspect="portrait"] {
  --at-text-title: 68px;
}
/* Calm: The clean explainer look: a soft cool-grey background, large plain sans-serif, minimal marks. */
[data-artifact-theme="calm"] {
  --at-paper: #F4F6F8;
  --at-paper-shade: #E9EDF1;
  --at-ink: #1E293B;
  --at-ink-muted: #526075;
  --at-line: #D5DCE3;
  --at-accent: #3366CC;
  --at-accent-2: #C2410C;
  --at-accent-3: #0F766E;
  --at-accent-4: #A16207;
  --at-highlight: rgba(255,214,64,0.4);
  --at-frame-shadow: 0 6px 20px rgba(30,41,59,0.08);
  --at-font-display: "Plus Jakarta Sans", "Inter", sans-serif;
  --at-font-body: "Inter", system-ui, sans-serif;
  --at-text-title: 72px;
  --at-weight-title: 700;
  --at-radius-frame: 16px;
}
[data-artifact-theme="calm"][data-aspect="portrait"] {
  --at-text-title: 60px;
}
/* Whiteboard: A real whiteboard: bright white board, plain informal lettering, hand-drawn underlines and arrows. */
[data-artifact-theme="whiteboard"] {
  --at-paper: #FFFFFF;
  --at-paper-shade: #F3F4F6;
  --at-ink: #111111;
  --at-ink-muted: #4A4A4A;
  --at-line: #D1D5DB;
  --at-accent: #1D4ED8;
  --at-accent-2: #DC2626;
  --at-accent-3: #15803D;
  --at-accent-4: #EA580C;
  --at-highlight: rgba(255,224,64,0.5);
  --at-frame-shadow: 0 0 0 rgba(0,0,0,0);
  --at-font-display: "Shantell Sans", "Lexend", sans-serif;
  --at-font-body: "Lexend", system-ui, sans-serif;
  --at-text-title: 72px;
  --at-weight-title: 700;
  --at-radius-frame: 6px;
}
[data-artifact-theme="whiteboard"][data-aspect="portrait"] {
  --at-text-title: 60px;
}
/* Cozy: Warm cream background, soft rounded fonts, gentle terracotta and sage. */
[data-artifact-theme="cozy"] {
  --at-paper: #FBF4EA;
  --at-paper-shade: #F3E7D6;
  --at-ink: #3B2F2A;
  --at-ink-muted: #6B5B52;
  --at-line: #E6D5C1;
  --at-accent: #B45A33;
  --at-accent-2: #5E7F62;
  --at-accent-3: #E8B4B8;
  --at-accent-4: #D9A441;
  --at-highlight: rgba(255,200,120,0.5);
  --at-frame-shadow: 0 10px 28px rgba(59,47,42,0.10);
  --at-font-display: "Quicksand", "Nunito", sans-serif;
  --at-font-body: "Nunito", system-ui, sans-serif;
  --at-text-title: 72px;
  --at-weight-title: 700;
  --at-radius-frame: 28px;
}
[data-artifact-theme="cozy"][data-aspect="portrait"] {
  --at-text-title: 60px;
}
/* Academic: Ivory background, serif titles, navy and burgundy: for conference and thesis talks. */
[data-artifact-theme="academic"] {
  --at-paper: #FBF9F4;
  --at-paper-shade: #F1EDE3;
  --at-ink: #1C2333;
  --at-ink-muted: #555E6E;
  --at-line: #DDD7C9;
  --at-accent: #1F3A68;
  --at-accent-2: #8C1C2B;
  --at-accent-3: #3E7C59;
  --at-accent-4: #B7862B;
  --at-highlight: rgba(255,214,64,0.4);
  --at-frame-shadow: 0 4px 14px rgba(28,35,51,0.08);
  --at-font-display: "Source Serif 4", "Source Sans 3", serif;
  --at-font-body: "Source Sans 3", system-ui, sans-serif;
  --at-text-title: 68px;
  --at-weight-title: 700;
  --at-radius-frame: 8px;
}
[data-artifact-theme="academic"][data-aspect="portrait"] {
  --at-text-title: 56px;
}
/* Night: Dark charcoal background, crisp sans-serif, bright cyan and lime accents. */
[data-artifact-theme="night"] {
  --at-paper: #12161F;
  --at-paper-shade: #1B2130;
  --at-ink: #E8ECF4;
  --at-ink-muted: #A3ADBF;
  --at-line: #2C3445;
  --at-accent: #22D3EE;
  --at-accent-2: #A3E635;
  --at-accent-3: #F472B6;
  --at-accent-4: #FBBF24;
  --at-highlight: rgba(250,204,21,0.32);
  --at-frame-shadow: 0 10px 30px rgba(0,0,0,0.45);
  --at-font-display: "IBM Plex Sans", system-ui, sans-serif;
  --at-font-body: "IBM Plex Sans", system-ui, sans-serif;
  --at-text-title: 72px;
  --at-weight-title: 600;
  --at-radius-frame: 16px;
}
[data-artifact-theme="night"][data-aspect="portrait"] {
  --at-text-title: 60px;
}
```
