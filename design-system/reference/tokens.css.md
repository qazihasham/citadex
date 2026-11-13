# tokens.css

The design tokens as CSS custom properties: colour layers, type scale, spacing, radii, shadows, motion, breakpoints. Also included at the top of citadex.css.

Reference only: this is the original Citadex Navy implementation, kept for its styling, motion and UI behaviour. App code is written fresh in the chosen framework from these references; do not import this file.

```css
/* Citadex Navy tokens — generated from tokens.json. Do not edit by hand. */
:root {
  color-scheme: dark;
  /* Colour */
  --bg: #0E1116;
  --bg-well: #111419;
  --surface-1: #16191F;
  --surface-2: #1C2028;
  --surface-3: #242933;
  --surface-4: #2F3540;
  --surface-sheet: #191C23;
  --surface-avatar: #2A3446;
  --chrome: rgba(14,17,22,0.74);
  --sheet-foot: rgba(14,17,22,0.32);
  --scrim: rgba(6,8,12,0.6);
  --line: rgba(160,172,196,0.13);
  --line-strong: rgba(160,172,196,0.24);
  --line-focus: rgba(160,172,196,0.38);
  --hover: rgba(160,172,196,0.08);
  --ink: #E6E9EF;
  --ink-muted: #B0B7C3;
  --ink-subtle: #8A92A0;
  --ink-on-selected: #C5CCD8;
  --accent: #8FA9D8;
  --accent-ink: #0E1116;
  --accent-deep: #4F6A99;
  --focus-halo: rgba(143,169,216,0.2);
  --selected: #1F2A3D;
  --selected-line: rgba(143,169,216,0.5);
  --passage: rgba(143,169,216,0.38);
  --primary: #3A5FD9;
  --primary-hover: #4566DE;
  --on-primary: #FFFFFF;
  --switch-knob: #C2C8D2;
  --mark: #222B3B;
  --mark-ink: #A9BDE0;
  --success: #6CC995;
  --success-soft: rgba(108,201,149,0.12);
  --warning: #E5B65C;
  --warning-soft: rgba(229,182,92,0.12);
  --danger: #F0806F;
  --danger-soft: rgba(240,128,111,0.12);
  --danger-fill: #C2412F;
  --info-soft: rgba(143,169,216,0.12);
  --cobalt: #2A4FC2;
  --indigo: #4A35B8;
  --berry: #9A2E5E;
  --teal: #0F7064;
  --brick: #B03E22;
  --forest: #2E7A33;
  --amber: #B8641A;
  --gold: #9C7A12;
  --slate: #4A5A7A;
  --on-saturated: #FFFFFF;
  --project-ruby: #960F27;
  --project-copper: #863906;
  --project-bronze: #715405;
  --project-moss: #3D6007;
  --project-pine: #05593F;
  --project-ocean: #005677;
  --project-violet: #5D3088;
  --project-plum: #843B7E;
  --project-wine: #6D2545;
  --project-cocoa: #5D3C34;
  --project-none: #525048;
  /* Spacing (4px grid) */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-7: 32px;
  --space-8: 40px;
  --space-9: 48px;
  --space-10: 64px;
  /* Radius */
  --radius-xs: 6px;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-xl: 20px;
  --radius-2xl: 24px;
  --radius-3xl: 28px;
  --radius-pill: 999px;
  /* Shadow */
  --shadow-pop: 0 18px 44px rgba(3,4,8,0.55);
  --shadow-sheet: 0 32px 80px rgba(3,4,8,0.55);
  --shadow-tile: inset 0 1px 0 rgba(255,255,255,0.2), 0 6px 14px -6px rgba(0,0,0,0.6);
  --shadow-composer: 0 10px 30px rgba(3,4,8,0.35);
  /* Size */
  --control-xs: 28px;
  --control-sm: 36px;
  --control-md: 40px;
  --control-lg: 48px;
  --control-xl: 52px;
  --touch-target: 44px;
  --bp-compact: 600px;
  --bp-medium: 1024px;
  --content-max: 1440px;
  --card-min: 15rem;
  --tile-min: 9.5rem;
  --thumb-aspect: 4 / 3;
  --appbar-blur: 20px;
  --measure: 45rem;
  --panel-rail: 56px;
  --panel-min: 280px;
  --panel-w: 360px;
  --panel-max: 560px;
  --panel-header: 56px;
  --bp-composer-narrow: 480px;
  --bp-panel-stack: 900px;
  --bp-panel-expanded: 1280px;
  --menu-w: 22rem;
  /* Menu list: every floating list (Menu, Select, VoicePicker, TagPicker) reads these, so one change restyles them all */
  --menu-surface: var(--surface-2);
  --menu-line: var(--line-strong);
  --menu-highlight: var(--selected);
  --menu-min-w: 12rem;
  --menu-inset: var(--space-1);
  --menu-row: 36px;
  --menu-row-x: var(--space-2);
  --menu-row-gap: var(--space-2);
  --menu-icon: 16px;
  --menu-radius: var(--radius-md);
  --menu-row-radius: var(--radius-sm);
  --conversation-min: 30rem;
  --zoom-field-w: 5.5rem;
  --popover-w: 20rem;
  /* Dialogs: every Dialog and Studio sheet reads these */
  --dialog-w-sm: 26rem;
  --dialog-w-md: 32rem;
  --dialog-w-lg: 40rem;
  --dialog-inset: var(--space-5);
  --dialog-edge: var(--space-10);
  --dialog-gap: var(--space-4);
  --dialog-radius: var(--radius-2xl);
  /* Fields: every TextField, Select trigger, VoicePicker trigger and search box */
  --field-h: var(--control-md);
  --field-x: var(--space-3);
  --field-radius: var(--radius-md);
  --field-label-gap: var(--space-2);
  /* Anything floating keeps this gap from the window edge */
  --float-edge: var(--space-3);
  --figure-preview-max-h: 16rem;
  --host-container: 30rem;
  --source-viewer-wide: 40rem;
  --hairline: 1px;
  --ring-width: 2px;
  --ring-offset: 2px;
  /* Motion (added 2026-11-10) */
  --ease-out: cubic-bezier(.23, 1, .32, 1);
  --ease-standard: ease;
  --ease-linear: linear;
  --weight-regular: 400;
  --weight-medium: 500;
  --weight-semibold: 600;
  --icon-size: 18px;
  --icon-stroke: 1.75;
  --icon-stroke-strong: 2;
  --dur-tooltip: 125ms;
  --dur-fade: 140ms;
  --dur-menu: 150ms;
  --dur-press: 160ms;
  --dur-menu-open: 180ms;
  --dur-fade-slow: 200ms;
  --dur-dialog-out: 170ms;
  --dur-hover-slow: 220ms;
  --dur-dialog-in: 300ms;
  --dur-toast: 320ms;
  --dur-spin: 720ms;
  --dur-indeterminate: 1.4s;
  --dur-shimmer: 1.6s;
  --dur-progress: 300ms;
  --dur-pulse: 2s;
  --stagger: 35ms;
  --press-scale: .97;
  --press-scale-card: .985;
  --pop-from-scale: .96;
  --pop-from-y: -4px;
  --dialog-from-scale: .965;
  --dialog-from-y: 12px;
  --dialog-from-blur: 4px;
  --check-from-scale: .5;
  --shimmer-angle: 100deg;
  --page-aspect: 0.707;
  /* Type scale (added 2026-11-10): size, leading, weight, tracking per role */
  --type-display-size: 2.5rem; --type-display-size-compact: 1.875rem; --type-display-leading: 1.1; --type-display-weight: 600; --type-display-tracking: -0.022em;
  --type-page-title-size: 1.625rem; --type-page-title-size-compact: 1.375rem; --type-page-title-leading: 1.2; --type-page-title-weight: 600; --type-page-title-tracking: -0.018em;
  --type-sheet-title-size: 1.25rem; --type-sheet-title-leading: 1.3; --type-sheet-title-weight: 600; --type-sheet-title-tracking: -0.012em;
  --type-project-title-size: 1.25rem; --type-project-title-leading: 1.22; --type-project-title-weight: 600; --type-project-title-tracking: -0.015em;
  --type-card-title-size: 1.125rem; --type-card-title-leading: 1.3; --type-card-title-weight: 500; --type-card-title-tracking: -0.01em;
  --type-panel-title-size: 1rem; --type-panel-title-leading: 1.3; --type-panel-title-weight: 600; --type-panel-title-tracking: -0.008em;
  --type-body-lg-size: 1.0625rem; --type-body-lg-leading: 1.65; --type-body-lg-weight: 400; --type-body-lg-tracking: 0;
  --type-body-size: 0.9375rem; --type-body-leading: 1.5; --type-body-weight: 400; --type-body-tracking: 0;
  --type-label-size: 0.875rem; --type-label-leading: 1.35; --type-label-weight: 500; --type-label-tracking: 0;
  --type-meta-size: 0.8125rem; --type-meta-leading: 1.45; --type-meta-weight: 400; --type-meta-tracking: 0;
  --type-menu-size: 0.875rem; --type-menu-leading: 1.35; --type-menu-weight: 400; --type-menu-tracking: 0;
  --type-field-size: 0.875rem; --type-field-leading: 1.35; --type-field-weight: 400; --type-field-tracking: 0;
  --type-field-label-size: 0.875rem; --type-field-label-leading: 1.35; --type-field-label-weight: 500; --type-field-label-tracking: 0;
  --type-group-label-size: 1rem; --type-group-label-leading: 1.3; --type-group-label-weight: 600; --type-group-label-tracking: -0.008em;
  --type-row-title-size: 0.9375rem; --type-row-title-leading: 1.35; --type-row-title-weight: 600; --type-row-title-tracking: 0;
  --type-dialog-title-size: 1.0625rem; --type-dialog-title-leading: 1.3; --type-dialog-title-weight: 600; --type-dialog-title-tracking: -0.008em;
  --type-caption-size: 0.75rem; --type-caption-leading: 1.35; --type-caption-weight: 500; --type-caption-tracking: 0.005em;
  --type-overline-size: 0.75rem; --type-overline-leading: 1.3; --type-overline-weight: 600; --type-overline-tracking: 0.06em;
  --type-badge-size: 0.6875rem; --type-badge-leading: 1; --type-badge-weight: 600; --type-badge-tracking: 0.02em;
  /* Z-index */
  --z-sticky: 20;
  --z-dialog: 30;
  --z-menu: 40;
  --z-toast: 50;
  /* Type */
  --font-sans: system-ui, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
}

/* Touch pointers get full-size menu rows and fields */
@media (pointer: coarse) { :root { --menu-row: var(--touch-target); --field-h: var(--touch-target); } }

/* Text styles: class="cx-text-<name>" */
.cx-text-display{font-family:var(--font-sans);font-size:2.5rem;line-height:1.1;font-weight:600;letter-spacing:-0.022em}
.cx-text-page-title{font-family:var(--font-sans);font-size:1.625rem;line-height:1.2;font-weight:600;letter-spacing:-0.018em}
.cx-text-sheet-title{font-family:var(--font-sans);font-size:1.25rem;line-height:1.3;font-weight:600;letter-spacing:-0.012em}
.cx-text-project-title{font-family:var(--font-sans);font-size:1.25rem;line-height:1.22;font-weight:600;letter-spacing:-0.015em}
.cx-text-card-title{font-family:var(--font-sans);font-size:1.125rem;line-height:1.3;font-weight:500;letter-spacing:-0.01em}
.cx-text-panel-title{font-family:var(--font-sans);font-size:1rem;line-height:1.3;font-weight:600;letter-spacing:-0.008em}
.cx-text-body-lg{font-family:var(--font-sans);font-size:1.0625rem;line-height:1.65;font-weight:400}
.cx-text-body{font-family:var(--font-sans);font-size:0.9375rem;line-height:1.5;font-weight:400}
.cx-text-label{font-family:var(--font-sans);font-size:0.875rem;line-height:1.35;font-weight:500}
.cx-text-menu{font-family:var(--font-sans);font-size:0.8125rem;line-height:1.35;font-weight:400}
.cx-text-meta{font-family:var(--font-sans);font-size:0.8125rem;line-height:1.45;font-weight:400}
.cx-text-caption{font-family:var(--font-sans);font-size:0.75rem;line-height:1.35;font-weight:500;letter-spacing:0.005em}
.cx-text-overline{font-family:var(--font-sans);font-size:0.75rem;line-height:1.3;font-weight:600;letter-spacing:0.06em;text-transform:uppercase}
.cx-text-badge{font-family:var(--font-sans);font-size:0.6875rem;line-height:1;font-weight:600;letter-spacing:0.02em}

/* Artifact themes: how videos and slide decks look. Not the app UI's Theme.
   Shared values sit on [data-artifact-theme]; each theme sets its own colours, fonts, title size and frame shape.
   Components use only --at-* names. Canvas units: 1920x1080 landscape, 1080x1920 portrait. */
[data-artifact-theme] {
  --at-laser: #E5322D;
  --at-laser-halo: rgba(229,50,45,0.28);
  --at-text-bullet: 40px;
  --at-text-caption: 26px;
  --at-text-kicker: 28px;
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
/* Whiteboard: A real whiteboard: bright white board, marker lettering, hand-drawn underlines and arrows. */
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
  --at-font-display: "Permanent Marker", "Patrick Hand", sans-serif;
  --at-font-body: "Patrick Hand", system-ui, sans-serif;
  --at-text-title: 72px;
  --at-weight-title: 400;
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
