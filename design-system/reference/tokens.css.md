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
  --project-ruby: #8D1828;
  --project-copper: #7E390B;
  --project-bronze: #6E540A;
  --project-moss: #3E5E0E;
  --project-pine: #0A553D;
  --project-ocean: #005675;
  --project-violet: #58307F;
  --project-plum: #7F3E7A;
  --project-wine: #662542;
  --project-cocoa: #583A32;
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
  --shadow-primary: inset 0 1px 0 rgba(255,255,255,0.16), 0 6px 16px -8px rgba(58,95,217,0.7);
  --shadow-composer: 0 10px 30px rgba(3,4,8,0.35);
  /* Size */
  --control-sm: 36px;
  --control-md: 40px;
  --control-lg: 48px;
  --control-xl: 52px;
  --touch-target: 44px;
  --bp-compact: 600px;
  --bp-medium: 1024px;
  --content-max: 1440px;
  --measure: 45rem;
  --panel-rail: 56px;
  --panel-min: 280px;
  --panel-w: 360px;
  --panel-max: 440px;
  --panel-header: 56px;
  /* Z-index */
  --z-sticky: 20;
  --z-menu: 30;
  --z-toast: 40;
  --z-dialog: 50;
  /* Type */
  --font-sans: system-ui, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
}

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
.cx-text-meta{font-family:var(--font-sans);font-size:0.8125rem;line-height:1.45;font-weight:400}
.cx-text-caption{font-family:var(--font-sans);font-size:0.75rem;line-height:1.35;font-weight:500;letter-spacing:0.005em}
.cx-text-overline{font-family:var(--font-sans);font-size:0.75rem;line-height:1.3;font-weight:600;letter-spacing:0.06em;text-transform:uppercase}
.cx-text-badge{font-family:var(--font-sans);font-size:0.6875rem;line-height:1;font-weight:600;letter-spacing:0.02em}

```
