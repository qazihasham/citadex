# citadex.css

Every token, the zero-specificity base, the `cx-text-*` text styles and every component's styles (classes prefixed `cx-`).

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

/* Base — zero specificity, so your own styles always win. */
:where(html) { background: var(--bg); -webkit-text-size-adjust: 100%; }
:where(body) { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--font-sans); font-size: 0.9375rem; line-height: 1.5; -webkit-font-smoothing: antialiased; }
:where(*, *::before, *::after) { box-sizing: border-box; }

/* Citadex Navy — component styles.
   Colour, spacing, radius, shadow, size and z-index all come from tokens.css; only motion curves live here.
   Text sizes are in rem so the layout grows with the reader's text-size setting.
   Components adapt to the width they are given (container queries), not to the window. */
:root{--cx-ease-out:cubic-bezier(.23,1,.32,1);--cx-ease-io:cubic-bezier(.77,0,.175,1);--cx-ease-drawer:cubic-bezier(.32,.72,0,1)}
html,body{background:var(--bg);color:var(--ink)}
body{margin:0;font-family:var(--font-sans);font-size:.9375rem;line-height:1.5;-webkit-font-smoothing:antialiased;font-optical-sizing:auto;text-rendering:optimizeLegibility}
[class^="cx-"],[class*=" cx-"],[class^="cx-"]::before,[class^="cx-"]::after{box-sizing:border-box}
:where(button[class*="cx-"],a[class*="cx-"]){font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
.cx-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.cx-ic{flex:none;display:block}
:where(.cx-btn,.cx-iconbtn,.cx-chip,.cx-tab,.cx-seg button,.cx-check,.cx-radio,.cx-opt,.cx-tile,.cx-sug,.cx-menu__item,.cx-send,.cx-img,.cx-brand,.cx-toast__act):focus-visible{outline:2px solid var(--accent);outline-offset:2px}

/* Layout helpers (also used by the previews) */
.cx-demo{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-3);padding:var(--space-4)}
.cx-demo--col{flex-direction:column;flex-wrap:nowrap;align-items:stretch}
.cx-demo--form{gap:var(--space-6)}
.cx-demo--tight{gap:0}
.cx-demo--grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr));gap:var(--space-3);padding:var(--space-4)}
.cx-stack{display:flex;flex-direction:column;gap:var(--space-6)}
.cx-row-wrap{display:flex;flex-wrap:wrap;align-items:flex-start;gap:var(--space-5) var(--space-8)}

/* Type styles that step down on compact widths (the tokens hold the regular sizes) */
@media (max-width:600px){
  .display{font-size:1.875rem}
  .page-title{font-size:1.375rem}
  .sheet-title{font-size:1.125rem}
}

/* Button */
.cx-btn{appearance:none;border:0;margin:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);min-height:var(--control-md);padding:0 var(--space-4);border-radius:var(--radius-pill);font-size:.875rem;font-weight:500;line-height:1.2;white-space:nowrap;text-decoration:none;transition:transform 160ms var(--cx-ease-out),background-color 160ms ease,color 160ms ease,box-shadow 160ms ease}
.cx-btn:active:not(:disabled){transform:scale(.97)}
.cx-btn:disabled{cursor:default}
.cx-btn--sm{min-height:var(--control-sm);padding:0 var(--space-3);font-size:.8125rem}
.cx-btn--lg{min-height:var(--control-lg);padding:0 var(--space-6);font-weight:600}
.cx-btn--primary{background:var(--primary);color:var(--on-primary);box-shadow:var(--shadow-primary)}
.cx-btn--tonal{background:var(--surface-2);color:var(--ink)}
.cx-btn--ghost{background:transparent;color:var(--ink)}
.cx-btn--danger{background:var(--danger-fill);color:var(--on-primary)}
.cx-btn:disabled:not(.is-loading){background:var(--surface-3);color:var(--ink-muted);box-shadow:none}
.cx-btn__label{display:inline-flex;align-items:center;min-width:0}
.cx-btn.is-loading .cx-spin{color:currentColor}
.cx-btn-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}

/* Icon button: 40px, optically pulled to the edge it sits against */
.cx-iconbtn{appearance:none;border:0;margin:0;cursor:pointer;display:inline-grid;place-items:center;width:var(--control-md);height:var(--control-md);border-radius:var(--radius-pill);background:transparent;color:var(--ink-muted);flex:none;transition:transform 160ms var(--cx-ease-out),background-color 160ms ease,color 160ms ease}
.cx-iconbtn:active:not(:disabled){transform:scale(.97)}
.cx-iconbtn:disabled{opacity:.45;cursor:default}
.cx-iconbtn--round{width:var(--touch-target);height:var(--touch-target);background:var(--surface-2);color:var(--ink)}
.cx-iconbtn[aria-pressed="true"]{color:var(--accent)}

/* Segmented control */
.cx-seg{display:inline-flex;max-width:100%;border:1px solid var(--line-strong);border-radius:var(--radius-pill);overflow:hidden}
.cx-seg button{appearance:none;border:0;margin:0;cursor:pointer;background:transparent;display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);flex:1 1 auto;min-height:var(--control-md);padding:0 var(--space-4);font-size:.875rem;color:var(--ink-muted);white-space:nowrap;transition:background-color 180ms ease,color 180ms ease}
.cx-seg button+button{border-left:1px solid var(--line-strong)}
.cx-seg button[aria-pressed="true"]{background:var(--surface-3);color:var(--ink)}
.cx-seg__ck{display:none}
.cx-seg button[aria-pressed="true"] .cx-seg__ck{display:block;animation:cx-pop 240ms var(--cx-ease-out)}
@keyframes cx-pop{from{opacity:0;transform:scale(.5)}}

/* Tabs: wrap on wide screens, scroll sideways on narrow ones */
.cx-tabs{display:flex;gap:var(--space-1);min-width:0;overflow-x:auto;scrollbar-width:none;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - var(--space-6)),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - var(--space-6)),transparent);padding-right:var(--space-6)}
.cx-tabs::-webkit-scrollbar{display:none}
.cx-tab{appearance:none;border:0;margin:0;cursor:pointer;background:transparent;display:inline-flex;align-items:center;gap:var(--space-2);flex:none;min-height:var(--control-md);padding:0 var(--space-4);border-radius:var(--radius-pill);font-size:.875rem;font-weight:500;color:var(--ink-muted);white-space:nowrap;transition:background-color 180ms ease,color 180ms ease,transform 160ms var(--cx-ease-out)}
.cx-tab:active{transform:scale(.97)}
.cx-tab[aria-pressed="true"]{background:var(--surface-3);color:var(--ink)}

/* Chip, dot, tag */
.cx-chip{appearance:none;margin:0;cursor:pointer;display:inline-flex;align-items:center;gap:var(--space-2);max-width:100%;min-height:var(--control-md);padding:0 var(--space-3);border-radius:var(--radius-md);background:var(--surface-2);border:1px solid var(--line);color:var(--ink-muted);font-size:.875rem;white-space:nowrap;transition:background-color 160ms ease,border-color 160ms ease,color 160ms ease,transform 160ms var(--cx-ease-out)}
.cx-chip:active:not(:disabled){transform:scale(.97)}
.cx-chip--pill{border-radius:var(--radius-pill)}
.cx-chip--outline{background:transparent;border-color:var(--line-strong);color:var(--ink);min-height:var(--touch-target);padding:0 var(--space-4);font-size:.9375rem;border-radius:var(--radius-pill)}
.cx-chip[aria-pressed="true"]{background:var(--surface-3);color:var(--ink);border-color:var(--line-focus)}
.cx-chip__l{min-width:0;overflow:hidden;text-overflow:ellipsis}
.cx-chip__n{font-size:.75rem;font-weight:600;color:var(--ink-subtle);font-variant-numeric:tabular-nums}
.cx-chip-row{display:flex;flex-wrap:wrap;gap:var(--space-2)}
.cx-tag{display:inline-flex;align-items:center;gap:var(--space-1);min-height:24px;padding:0 var(--space-3);border-radius:var(--radius-pill);background:var(--surface-3);color:var(--ink-muted);font-size:.75rem;font-weight:600;line-height:1;white-space:nowrap}
.cx-tag.has-x{padding-right:var(--space-1)}
.cx-tag__x{appearance:none;border:0;margin:0;padding:0;cursor:pointer;display:grid;place-items:center;width:20px;height:20px;border-radius:var(--radius-pill);background:transparent;color:var(--ink-muted);transition:background-color 160ms ease,color 160ms ease}
.cx-tag__x:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.cx-chip--add{border-radius:var(--radius-pill);background:transparent;border-style:dashed;border-color:var(--line-focus);color:var(--ink-muted)}

/* Badge, kbd */
.cx-badge{display:inline-flex;align-items:center;font-size:.6875rem;font-weight:600;letter-spacing:.02em;line-height:1;padding:var(--space-1) var(--space-2);border-radius:var(--radius-pill);white-space:nowrap}
.cx-badge--new{background:var(--ink);color:var(--bg)}
.cx-badge--neutral{background:var(--surface-3);color:var(--ink-muted)}
.cx-badge--beta{border:1px solid var(--line-focus);color:var(--ink-muted);font-size:.625rem;letter-spacing:.06em;padding:3px 6px}
.cx-badge--plus{font-weight:700;letter-spacing:.08em;padding:6px var(--space-2);border-radius:var(--radius-sm);background:var(--surface-3);color:var(--ink-muted)}
.cx-badge--success{background:var(--success-soft);color:var(--success)}
.cx-badge--warning{background:var(--warning-soft);color:var(--warning)}
.cx-badge--danger{background:var(--danger-soft);color:var(--danger)}
.cx-badge--info{background:var(--info-soft);color:var(--accent)}
.cx-kbd{display:inline-flex;align-items:center;font:600 .6875rem/1 var(--font-sans);color:var(--ink-muted);background:var(--surface-3);border:1px solid var(--line-strong);border-radius:var(--radius-xs);padding:3px 6px;white-space:nowrap}

/* Avatar, app icon, logo */
.cx-avatar{display:inline-grid;place-items:center;flex:none;border-radius:999px;background:var(--surface-avatar);color:var(--ink);font-weight:600;letter-spacing:.02em}
.cx-avatar--sm{width:28px;height:28px;font-size:.6875rem}
.cx-avatar--md{width:36px;height:36px;font-size:.8125rem;box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--accent-deep);margin:var(--space-1)}
.cx-avatar--lg{width:56px;height:56px;font-size:1.125rem;box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--accent-deep);margin:var(--space-1)}
.cx-appicon{display:inline-grid;place-items:center;flex:none;color:var(--on-saturated);box-shadow:var(--shadow-tile)}
.cx-appicon--sm{width:28px;height:28px;border-radius:var(--radius-sm)}
.cx-appicon--md{width:48px;height:48px;border-radius:var(--radius-md)}
.cx-appicon--lg{width:56px;height:56px;border-radius:var(--radius-lg)}
.cx-appicon .cx-ic{stroke-width:2}
.cx-appicon .cx-spin{color:var(--on-saturated)}
.cx-mark{width:32px;height:32px;border-radius:var(--radius-md);background:var(--mark);color:var(--mark-ink);display:grid;place-items:center;flex:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}

/* Fields: label 8px above the control, hint 8px below; fields stack 24px apart */
.cx-field{display:flex;flex-direction:column;gap:var(--space-2);min-width:0}
.cx-label{display:flex;align-items:center;gap:var(--space-2);margin:0;font-size:.9375rem;font-weight:500;line-height:1.4;color:var(--ink)}
.cx-hint{margin:0;font-size:.8125rem;line-height:1.45;color:var(--ink-subtle)}
.cx-error{display:flex;align-items:center;gap:var(--space-2);margin:0;font-size:.8125rem;line-height:1.45;color:var(--danger)}
.cx-input{display:block;width:100%;min-height:var(--control-xl);padding:0 var(--space-4);border-radius:var(--radius-md);background:var(--bg-well);border:1px solid var(--line-strong);color:var(--ink);font:inherit;font-size:1rem;transition:border-color 160ms ease,box-shadow 160ms ease}
.cx-input--multi{min-height:7.5rem;padding:var(--space-3) var(--space-4);line-height:1.55;resize:vertical}
.cx-input::placeholder{color:var(--ink-subtle)}
.cx-input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px var(--focus-halo)}
.cx-field.is-error .cx-input{border-color:var(--danger)}
.cx-input-wrap{position:relative}
.cx-input-wrap .cx-input{padding-right:5rem}
.cx-input-kbd{position:absolute;right:var(--space-3);top:var(--space-3);pointer-events:none}
.cx-select{position:relative;display:inline-flex;width:15rem;max-width:100%}
.cx-select select{appearance:none;-webkit-appearance:none;width:100%;min-height:var(--control-xl);padding:0 var(--space-8) 0 var(--space-4);border-radius:var(--radius-md);background:var(--bg-well);border:1px solid var(--line-strong);color:var(--ink);font:inherit;font-size:1rem;cursor:pointer;transition:border-color 160ms ease,box-shadow 160ms ease}
.cx-select select:focus-visible{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px var(--focus-halo)}
.cx-select option{background:var(--surface-1);color:var(--ink)}
.cx-select .cx-ic{position:absolute;right:var(--space-4);top:50%;margin-top:-8px;pointer-events:none;color:var(--ink-muted)}
.cx-search{display:flex;align-items:center;gap:var(--space-2);width:min(100%,20rem);min-height:var(--touch-target);padding:0 var(--space-4);border-radius:var(--radius-pill);background:var(--surface-1);border:1px solid var(--line-strong);color:var(--ink-muted);transition:border-color 160ms ease,box-shadow 160ms ease}
.cx-search:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px var(--focus-halo)}
.cx-search input{flex:1;min-width:0;min-height:42px;background:none;border:0;outline:none;font:inherit;font-size:.9375rem;color:var(--ink)}
.cx-search input::placeholder{color:var(--ink-subtle)}

/* Checkbox, radio: 44px rows; the box lines up with text above it via negative inset */
.cx-check,.cx-radio{appearance:none;border:0;margin:0;cursor:pointer;background:transparent;display:flex;align-items:center;gap:var(--space-3);width:100%;min-height:var(--touch-target);padding:0 var(--space-3);border-radius:var(--radius-md);font-size:.9375rem;color:var(--ink);text-align:left;transition:background-color 160ms ease}
.cx-check:disabled,.cx-radio:disabled{opacity:.5;cursor:default}
.cx-check__box{width:20px;height:20px;border-radius:var(--radius-xs);border:1.5px solid var(--line-focus);display:grid;place-items:center;flex:none;color:var(--accent-ink);transition:background-color 160ms ease,border-color 160ms ease}
.cx-check__box .cx-ic{opacity:0;transform:scale(.5);transition:opacity 140ms ease,transform 220ms var(--cx-ease-out);stroke-width:2.6}
[aria-checked="true"] > .cx-check__box{background:var(--accent);border-color:var(--accent)}
[aria-checked="true"] > .cx-check__box .cx-ic{opacity:1;transform:none}
.cx-check__ic{color:var(--accent)}
.cx-check__label{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cx-srcrow .cx-check__box{order:3}
.cx-radios,.cx-checks{display:flex;flex-direction:column;align-items:stretch;min-width:0;margin:0 calc(var(--space-3) * -1)}
.cx-radio__dot{width:20px;height:20px;border-radius:999px;border:1.5px solid var(--line-focus);display:grid;place-items:center;flex:none;transition:border-color 160ms ease}
.cx-radio__dot::after{content:'';width:10px;height:10px;border-radius:999px;background:var(--accent);transform:scale(.4);opacity:0;transition:transform 200ms var(--cx-ease-out),opacity 140ms ease}
.cx-radio[aria-checked="true"] .cx-radio__dot{border-color:var(--accent)}
.cx-radio[aria-checked="true"] .cx-radio__dot::after{transform:none;opacity:1}

/* Switch */
.cx-switch-row{display:flex;align-items:center;justify-content:space-between;gap:var(--space-6);width:100%}
.cx-switch-row .cx-hint{margin-top:var(--space-1);max-width:40rem}
.cx-switch{appearance:none;margin:0;padding:0;cursor:pointer;position:relative;width:52px;height:32px;border-radius:999px;background:var(--surface-4);border:1px solid var(--line-strong);flex:none;transition:background-color 220ms ease,border-color 220ms ease}
.cx-switch::after{content:'';position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:999px;background:var(--switch-knob);box-shadow:0 1px 3px rgba(0,0,0,.4);transition:transform 280ms var(--cx-ease-drawer),background-color 220ms ease}
.cx-switch[aria-checked="true"]{background:var(--primary);border-color:transparent}
.cx-switch[aria-checked="true"]::after{transform:translateX(20px);background:var(--on-primary)}
.cx-switch:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.cx-switch:disabled{opacity:.5;cursor:default}

/* Option cards */
.cx-opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr));gap:var(--space-3);width:100%}
.cx-opt{appearance:none;margin:0;cursor:pointer;position:relative;display:flex;flex-direction:column;gap:var(--space-1);padding:var(--space-4) var(--space-5) var(--space-5);border-radius:var(--radius-xl);background:transparent;border:1px solid var(--line-strong);color:var(--ink);text-align:left;transition:background-color 220ms ease,border-color 220ms ease,transform 160ms var(--cx-ease-out)}
.cx-opt:active{transform:scale(.985)}
.cx-opt[aria-checked="true"]{background:var(--selected);border-color:var(--selected-line)}
.cx-opt__t{display:flex;align-items:center;gap:var(--space-2);padding-right:var(--space-8);font-size:.9375rem;font-weight:600;line-height:1.35}
.cx-opt__d{font-size:.875rem;line-height:1.45;color:var(--ink-muted)}
.cx-opt[aria-checked="true"] .cx-opt__d{color:var(--ink-on-selected)}
.cx-opt__ic{color:var(--ink-muted)}
.cx-opt__radio{position:absolute;top:var(--space-4);right:var(--space-4);width:22px;height:22px;border-radius:999px;background:var(--surface-3);display:grid;place-items:center;color:var(--accent-ink);transition:background-color 220ms ease}
.cx-opt__radio .cx-ic{opacity:0;transform:scale(.5);transition:opacity 160ms ease,transform 240ms var(--cx-ease-out);stroke-width:2.6}
.cx-opt[aria-checked="true"] .cx-opt__radio{background:var(--accent)}
.cx-opt[aria-checked="true"] .cx-opt__radio .cx-ic{opacity:1;transform:none}
.cx-opts--compact{grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));gap:var(--space-2)}
.cx-opts--compact .cx-opt{flex-direction:row;align-items:center;gap:var(--space-3);min-height:4.5rem;padding:var(--space-3) var(--space-4);border-radius:var(--radius-lg);background:var(--surface-2);border-color:transparent}
.cx-opts--compact .cx-opt__t{flex:1;padding-right:0;font-weight:400;font-size:.875rem;line-height:1.45}
.cx-opts--compact .cx-opt__radio{position:static;background:transparent;color:var(--ink)}
.cx-opts--compact .cx-opt[aria-checked="true"] .cx-opt__radio{background:transparent}
.cx-opts--compact .cx-opt[aria-checked="true"]{background:var(--selected);border-color:var(--selected-line)}

/* Slider */
.cx-slider{display:flex;align-items:center;gap:var(--space-4);width:100%}
.cx-slider input{flex:1;min-width:0;appearance:none;-webkit-appearance:none;height:var(--control-sm);background:transparent;margin:0;cursor:pointer}
.cx-slider input::-webkit-slider-runnable-track{height:6px;border-radius:999px;background:linear-gradient(90deg,var(--primary) var(--cx-pct),var(--surface-4) var(--cx-pct))}
.cx-slider input::-moz-range-track{height:6px;border-radius:999px;background:var(--surface-4)}
.cx-slider input::-moz-range-progress{height:6px;border-radius:999px;background:var(--primary)}
.cx-slider input::-webkit-slider-thumb{-webkit-appearance:none;width:24px;height:24px;margin-top:-9px;border-radius:999px;background:var(--on-primary);box-shadow:0 1px 4px rgba(0,0,0,.5);transition:transform 160ms var(--cx-ease-out)}
.cx-slider input::-moz-range-thumb{width:24px;height:24px;border:0;border-radius:999px;background:var(--on-primary);box-shadow:0 1px 4px rgba(0,0,0,.5)}
.cx-slider input:active::-webkit-slider-thumb{transform:scale(1.1)}
.cx-slider input:focus-visible{outline:2px solid var(--accent);outline-offset:4px;border-radius:999px}
.cx-slider__v{min-width:6rem;text-align:right;font-size:.875rem;font-variant-numeric:tabular-nums;color:var(--ink-muted)}

/* Image picker: a scroll-edge fade shows there is more to the right */
.cx-imgs-wrap{position:relative;width:100%}
.cx-imgs{display:flex;gap:var(--space-3);overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding:0 var(--space-1);padding:var(--space-1) var(--space-1) var(--space-3);scrollbar-width:thin;scrollbar-color:var(--surface-4) transparent;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - var(--space-9)),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - var(--space-9)),transparent)}
.cx-img{appearance:none;border:0;margin:0;cursor:pointer;background:transparent;flex:none;width:9.25rem;scroll-snap-align:start;display:flex;flex-direction:column;gap:var(--space-2);font-size:.8125rem;color:var(--ink-muted);text-align:left}
.cx-img:last-child{margin-right:var(--space-8)}
.cx-img__art{position:relative;display:block;aspect-ratio:4/3;border-radius:var(--radius-md);border:1px solid var(--line-strong);overflow:hidden;transition:box-shadow 200ms ease,transform 160ms var(--cx-ease-out)}
.cx-img:active .cx-img__art{transform:scale(.97)}
.cx-img[aria-checked="true"]{color:var(--ink)}
.cx-img[aria-checked="true"] .cx-img__art{box-shadow:0 0 0 2px var(--accent),0 0 0 5px var(--focus-halo)}
.cx-img__ck{position:absolute;top:var(--space-2);right:var(--space-2);width:24px;height:24px;border-radius:999px;background:var(--bg);color:var(--ink);display:grid;place-items:center;animation:cx-pop 240ms var(--cx-ease-out)}
.cx-imgs-next{position:absolute;right:0;top:calc(9.25rem * .375 - 18px);box-shadow:var(--shadow-pop)}

/* Composer: hides its source count when there is not room for both it and the prompt */
.cx-composer-wrap{container-type:inline-size;width:100%}
.cx-composer{display:flex;align-items:center;gap:var(--space-1);width:100%;min-height:4rem;padding:var(--space-2);border-radius:var(--radius-pill);background:var(--surface-1);border:1px solid var(--line-strong);box-shadow:var(--shadow-composer);transition:border-color 160ms ease}
.cx-composer:focus-within{border-color:var(--line-focus)}
.cx-composer input{flex:1;min-width:0;min-height:var(--touch-target);padding:0 var(--space-2);background:none;border:0;outline:none;font:inherit;font-size:1rem;color:var(--ink);text-overflow:ellipsis}
.cx-composer input::placeholder{color:var(--ink-subtle)}
.cx-composer__meta{font-size:.8125rem;font-weight:500;color:var(--ink-muted);white-space:nowrap;padding:0 var(--space-2)}
@container (max-width:30rem){.cx-composer__meta{display:none}}
.cx-send{appearance:none;border:0;margin:0;cursor:pointer;display:grid;place-items:center;width:var(--control-lg);height:var(--control-lg);border-radius:999px;background:var(--primary);color:var(--on-primary);flex:none;transition:transform 160ms var(--cx-ease-out),background-color 160ms ease}
.cx-send:active:not(:disabled){transform:scale(.97)}
.cx-send:disabled{background:var(--surface-3);color:var(--ink-muted);cursor:default}

/* Research box */
.cx-research{width:100%;padding:var(--space-3);border-radius:var(--radius-lg);background:var(--bg-well);border:1px solid var(--line);transition:border-color 160ms ease}
.cx-research:focus-within{border-color:var(--line-focus)}
.cx-research input{width:100%;min-height:var(--control-sm);padding:0 var(--space-1);background:none;border:0;outline:none;font:inherit;font-size:.9375rem;color:var(--ink)}
.cx-research input::placeholder{color:var(--ink-subtle)}
.cx-research__row{display:flex;align-items:center;gap:var(--space-2);margin-top:var(--space-2);min-width:0}
.cx-research__row .cx-chip{flex:0 1 auto;min-width:0;gap:var(--space-1);min-height:var(--control-sm);padding:0 var(--space-2) 0 var(--space-3);border-color:transparent;color:var(--ink);font-size:.8125rem}
.cx-research__row .cx-chip:first-child{flex:none}

.cx-research__go{width:var(--control-sm);height:var(--control-sm);margin:0 calc(var(--space-2) * -1) 0 auto}

/* Dropzone */
.cx-drop{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--space-3);width:100%;min-height:10rem;padding:var(--space-6);border-radius:var(--radius-xl);border:1.5px dashed var(--line-focus);color:var(--ink-muted);font-size:.875rem;text-align:center;cursor:pointer;transition:background-color 200ms ease,border-color 200ms ease,transform 240ms var(--cx-ease-out)}
.cx-drop.is-over{border-color:var(--accent);background:var(--focus-halo);transform:scale(1.01)}
.cx-drop:focus-within{border-color:var(--accent)}
.cx-drop input{position:absolute;inset:0;opacity:0;cursor:pointer}
.cx-drop__ic{width:var(--touch-target);height:var(--touch-target);border-radius:999px;background:var(--surface-2);color:var(--ink);display:grid;place-items:center}

/* Usage meter, progress, spinner, skeleton */
.cx-est{display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-1) var(--space-4);min-width:0;font-size:.875rem;line-height:1.35;color:var(--ink)}
.cx-est__l{font-size:.75rem;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-muted)}
.cx-est__i{display:inline-flex;align-items:center;gap:var(--space-2);font-variant-numeric:tabular-nums;white-space:nowrap}
.cx-est__i .cx-ic{color:var(--ink-muted)}
.cx-est__hint{flex-basis:100%;font-size:.75rem;color:var(--ink-subtle)}
.cx-est.is-busy .cx-est__i{color:var(--ink-muted)}
.cx-progress{display:flex;align-items:center;gap:var(--space-4);width:100%;font-size:.875rem;color:var(--ink-muted);font-variant-numeric:tabular-nums}
.cx-progress__bar{flex:1;height:8px;border-radius:999px;background:var(--surface-3);overflow:hidden}
.cx-progress__bar i{display:block;height:100%;background:var(--ink);transform-origin:left center;transition:transform 420ms var(--cx-ease-out)}
.cx-spin{color:var(--ink-muted);animation:cx-spin 720ms linear infinite}
@keyframes cx-spin{to{transform:rotate(360deg)}}
.cx-skel{display:block;position:relative;overflow:hidden;border-radius:var(--radius-sm);background:var(--surface-2)}
.cx-shimmer{position:relative;overflow:hidden}
.cx-skel::after,.cx-shimmer::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,transparent,var(--focus-halo),transparent);transform:translateX(-100%);animation:cx-shimmer 1.4s linear infinite}
@keyframes cx-shimmer{to{transform:translateX(100%)}}

/* Alert, toast, tooltip */
.cx-alert{display:flex;align-items:flex-start;gap:var(--space-3);width:100%;padding:var(--space-4);border-radius:var(--radius-lg);border:1px solid var(--line);background:var(--surface-1)}
.cx-alert > .cx-ic{margin-top:1px}
.cx-alert--info{background:var(--info-soft)}.cx-alert--info > .cx-ic{color:var(--accent)}
.cx-alert--success{background:var(--success-soft)}.cx-alert--success > .cx-ic{color:var(--success)}
.cx-alert--warning{background:var(--warning-soft)}.cx-alert--warning > .cx-ic{color:var(--warning)}
.cx-alert--danger{background:var(--danger-soft)}.cx-alert--danger > .cx-ic{color:var(--danger)}
.cx-alert__body{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:var(--space-1)}
.cx-alert__t{margin:0;font-size:.875rem;font-weight:600;line-height:1.4;color:var(--ink)}
.cx-alert__d{font-size:.875rem;line-height:1.5;color:var(--ink-muted)}
.cx-alert__body .cx-btn{margin-top:var(--space-2)}
.cx-alert > .cx-iconbtn{margin:calc(var(--space-2) * -1) calc(var(--space-2) * -1) calc(var(--space-2) * -1) 0}
.cx-toast{display:inline-flex;align-items:center;gap:var(--space-3);max-width:min(100%,30rem);padding:var(--space-3) var(--space-5);border-radius:var(--radius-pill);background:var(--ink);color:var(--bg);font-size:.875rem;font-weight:500;box-shadow:var(--shadow-pop);animation:cx-toast-in 320ms var(--cx-ease-out) both}
.cx-toast--danger .cx-ic{color:var(--danger-fill)}
.cx-toast__act{appearance:none;border:0;background:transparent;cursor:pointer;font:inherit;font-weight:600;color:var(--primary);padding:0;margin-left:var(--space-1);white-space:nowrap}
@keyframes cx-toast-in{from{opacity:0;transform:translateY(12px) scale(.97)}}
.cx-tip-anchor{position:relative;display:inline-flex}
.cx-tip{position:absolute;bottom:calc(100% + var(--space-2));left:50%;transform:translateX(-50%);transform-origin:bottom center;white-space:nowrap;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);background:var(--surface-4);color:var(--ink);font-size:.75rem;font-weight:500;line-height:1.4;box-shadow:var(--shadow-pop);pointer-events:none;z-index:var(--z-menu);animation:cx-tip-in 125ms var(--cx-ease-out)}
@keyframes cx-tip-in{from{opacity:0;transform:translateX(-50%) scale(.97)}}

/* Menu: 8px inset, item radius = menu radius − inset */
.cx-menu-anchor{position:relative;display:inline-flex}
.cx-menu-scrim{position:fixed;inset:0;z-index:var(--z-menu);background:transparent;border:0;cursor:default}
.cx-menu{position:absolute;top:calc(100% + var(--space-2));z-index:var(--z-menu);width:max-content;min-width:15rem;max-width:min(22rem,calc(100vw - var(--space-8)));padding:var(--space-2);border-radius:var(--radius-lg);background:var(--surface-3);border:1px solid var(--line-strong);box-shadow:var(--shadow-pop);animation:cx-menu-in 180ms var(--cx-ease-out)}
.cx-menu--start{left:0;transform-origin:top left}
.cx-menu--end{right:0;transform-origin:top right}
@keyframes cx-menu-in{from{opacity:0;transform:translateY(-4px) scale(.96)}}
.cx-menu__h{padding:var(--space-2) var(--space-3) var(--space-1);font-size:.75rem;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-muted)}
.cx-menu__sep{height:1px;background:var(--line);margin:var(--space-1) var(--space-2)}
.cx-menu__item{appearance:none;border:0;margin:0;cursor:pointer;background:transparent;display:flex;align-items:center;gap:var(--space-3);width:100%;min-height:var(--touch-target);padding:0 var(--space-3);border-radius:var(--radius-sm);font-size:.9375rem;color:var(--ink);text-align:left}
.cx-menu__label{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cx-menu__item.is-danger{color:var(--danger)}

/* Sheet: one inset (24px; 16px when narrow) shared by header, body and footer */
.cx-sheet{--cx-inset:var(--space-6);position:relative;container-type:inline-size;display:flex;flex-direction:column;width:100%;max-height:var(--cx-sheet-max,100vh);background:var(--surface-sheet);border:1px solid var(--line);border-radius:var(--radius-3xl);box-shadow:inset 0 1px 0 rgba(255,255,255,.04),var(--shadow-sheet);overflow:hidden;color:var(--ink)}
.cx-sheet__head{display:flex;align-items:center;gap:var(--space-3);padding:var(--space-5) calc(var(--cx-inset) - var(--space-2)) var(--space-5) var(--cx-inset)}
.cx-sheet__title{margin:0;flex:1;min-width:0;display:flex;align-items:center;gap:var(--space-3);font-size:1.25rem;font-weight:600;letter-spacing:-.012em;line-height:1.3}
.cx-sheet__body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:var(--space-6);padding:0 var(--cx-inset) var(--cx-inset)}
.cx-sheet__foot{display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-3) var(--space-4);padding:var(--space-4) var(--cx-inset) var(--space-4) var(--cx-inset);border-top:1px solid var(--line);background:var(--sheet-foot)}
.cx-sheet__actions{display:flex;align-items:center;gap:var(--space-2);margin-left:auto}
@container (max-width:35rem){
  .cx-sheet__head{padding:var(--space-4) var(--space-2) var(--space-4) var(--space-4)}
  .cx-sheet__title{font-size:1.125rem}
  .cx-sheet__body{gap:var(--space-5);padding:0 var(--space-4) var(--space-4)}
  .cx-sheet__foot{padding:var(--space-3) var(--space-4)}
  .cx-sheet__actions{width:100%;margin-left:0}
  .cx-sheet__actions .cx-btn{flex:1}
  .cx-sheet__foot .cx-est__l{display:none}
}
.cx-scrim{position:fixed;inset:0;z-index:var(--z-dialog);display:flex;align-items:center;justify-content:center;padding:var(--space-6) var(--space-4);background:var(--scrim);-webkit-backdrop-filter:blur(8px) saturate(120%);backdrop-filter:blur(8px) saturate(120%);animation:cx-fade 220ms ease both}
.cx-scrim__hit{position:absolute;inset:0;border:0;background:transparent;cursor:default}
.cx-scrim__slot{position:relative;width:100%;max-width:var(--cx-sheet-w,45rem);--cx-sheet-max:calc(100vh - var(--space-9));animation:cx-sheet-in 300ms var(--cx-ease-out) both}
.cx-scrim.is-closing{animation:cx-fade-out 170ms ease both}
.cx-scrim.is-closing .cx-scrim__slot{animation:cx-sheet-out 170ms var(--cx-ease-out) both}
@media (max-width:600px){
  .cx-scrim{align-items:flex-end;padding:var(--space-2) 0 0}
  .cx-scrim__slot{--cx-sheet-max:calc(100vh - var(--space-2))}
  .cx-scrim__slot .cx-sheet{border-bottom-left-radius:0;border-bottom-right-radius:0;padding-bottom:env(safe-area-inset-bottom)}
}
@keyframes cx-fade{from{opacity:0}}
@keyframes cx-fade-out{to{opacity:0}}
@keyframes cx-sheet-in{from{opacity:0;transform:translateY(12px) scale(.965);filter:blur(4px)}}
@keyframes cx-sheet-out{to{opacity:0;transform:translateY(6px) scale(.98)}}

/* App bar: brand · tabs · search · actions in one row; on compact screens brand + actions, then tabs, then search */
.cx-appbar{position:sticky;top:0;z-index:var(--z-sticky);display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;grid-template-areas:"brand tabs search end";align-items:center;gap:var(--space-2) var(--space-4);width:100%;padding:var(--space-3) var(--space-6);padding-left:max(var(--space-6),env(safe-area-inset-left));padding-right:max(var(--space-6),env(safe-area-inset-right));background:var(--chrome);-webkit-backdrop-filter:blur(20px) saturate(160%);backdrop-filter:blur(20px) saturate(160%)}
.cx-appbar__brand{grid-area:brand}
.cx-appbar__tabs{grid-area:tabs;min-width:0}
.cx-appbar__search{grid-area:search;display:flex;width:20rem}
.cx-appbar__search .cx-search{width:100%}
.cx-appbar__end{grid-area:end;display:flex;align-items:center;gap:var(--space-1)}
.cx-brand{display:inline-flex;align-items:center;gap:var(--space-3);min-height:var(--touch-target);font-size:1.25rem;font-weight:600;letter-spacing:-.02em;white-space:nowrap;color:var(--ink);text-decoration:none;border-radius:var(--radius-md)}
@media (max-width:1024px){
  .cx-appbar{grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"brand search end" "tabs tabs tabs"}
  .cx-appbar__search{width:auto;justify-content:flex-end}
  .cx-appbar__search .cx-search{width:min(100%,20rem)}
}
@media (max-width:640px){
  .cx-appbar{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"brand end" "tabs tabs" "search search";padding:var(--space-2) var(--space-4)}
  .cx-appbar__search,.cx-appbar__search .cx-search{width:100%}
  .cx-brand{font-size:1.0625rem}
}

/* Panel: header and body share one 16px inset */
.cx-panel{--cx-inset:var(--space-4);display:flex;flex-direction:column;width:100%;min-width:0;border-radius:var(--radius-2xl);background:var(--surface-1);border:1px solid var(--line);overflow:hidden}
.cx-panel__h{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);min-height:3.5rem;padding:var(--space-2) var(--space-2) var(--space-2) var(--cx-inset);border-bottom:1px solid var(--line)}
.cx-panel__t{margin:0;font-size:1rem;font-weight:600;letter-spacing:-.008em}
.cx-panel__body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:var(--space-4);padding:var(--space-4) var(--cx-inset) var(--cx-inset)}
.cx-panel__body > .cx-srcrow{margin:0 calc(var(--space-3) * -1);width:auto}
.cx-panel__acts{display:flex;align-items:center;flex:none}
.cx-panel__foot{display:flex;align-items:center;gap:var(--space-2);padding:var(--space-3) var(--cx-inset);border-top:1px solid var(--line)}
.cx-panel__foot > .cx-btn{flex:1}
.cx-panel .cx-out{margin:0 calc(var(--space-2) * -1);width:auto}
.cx-panel--rail{width:var(--panel-rail);flex:none;align-items:center;gap:var(--space-1);padding:var(--space-2) 0}
.cx-panel__sep{width:var(--space-6);height:1px;margin:var(--space-1) 0;background:var(--line)}
.cx-psec{display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
.cx-psec + .cx-psec{padding-top:var(--space-4);border-top:1px solid var(--line)}
.cx-psec__h{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);min-height:var(--space-6)}
.cx-psec__t{margin:0;font-size:.8125rem;font-weight:600;line-height:1.3;color:var(--ink-muted)}
.cx-psec__h > .cx-iconbtn{margin:calc(var(--space-2) * -1) calc(var(--space-2) * -1) calc(var(--space-2) * -1) 0}
.cx-psec__h > .cx-btn{margin-right:calc(var(--space-3) * -1)}
.cx-psec > .cx-checks{margin-top:calc(var(--space-1) * -1)}

/* Notebook card: 20px inset; the options button is centred on the icon and pulled into the corner */
.cx-cover-link{position:absolute;inset:0;z-index:0;border-radius:inherit}
.cx-cover-link:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.cx-nbcard{position:relative;display:flex;flex-direction:column;justify-content:space-between;gap:var(--space-6);min-height:11rem;padding:var(--space-5);border-radius:var(--radius-2xl);background:var(--surface-1);border:1px solid var(--line);transition:background-color 220ms ease,border-color 220ms ease,transform 160ms var(--cx-ease-out)}
.cx-nbcard:active{transform:scale(.985)}
.cx-nbcard:has(button:active){transform:none}
.cx-nbcard__top{display:flex;align-items:center;justify-content:space-between}
.cx-nbcard__top .cx-iconbtn{position:relative;z-index:1;margin-right:calc(var(--space-2) * -1)}
.cx-nbcard__t{margin:0 0 var(--space-1);font-size:1.125rem;font-weight:500;letter-spacing:-.01em;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cx-nbcard__m{margin:0;font-size:.875rem;color:var(--ink-subtle)}
.cx-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr));gap:var(--space-3)}

/* Project card: a coloured cover holding a stack of the notebooks inside it */
.cx-proj{position:relative;display:flex;flex-direction:column;justify-content:space-between;gap:var(--space-6);min-height:13.25rem;padding:var(--space-4) var(--space-5) var(--space-5);border-radius:var(--radius-2xl);overflow:hidden;isolation:isolate;color:#F2F6FC;transition:transform 160ms var(--cx-ease-out)}
.cx-proj:active{transform:scale(.985)}
.cx-proj:has(button:active){transform:none}
.cx-proj__art{position:absolute;inset:0;z-index:-2;width:100%;height:100%;transition:transform 700ms var(--cx-ease-out)}
.cx-proj::before{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(8,10,14,.1) 0%,rgba(8,10,14,.05) 38%,rgba(8,10,14,.8) 100%)}
.cx-proj__top{display:flex;align-items:center;justify-content:space-between;gap:var(--space-3);min-height:var(--control-md)}
.cx-proj__count{display:inline-flex;align-items:center;gap:var(--space-2);min-height:2rem;padding:0 var(--space-3);border-radius:var(--radius-pill);background:rgba(255,255,255,.16);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);color:#FFFFFF;font-size:.8125rem;font-weight:600;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}
.cx-proj__top .cx-iconbtn{position:relative;z-index:1;color:#E4EBF6;margin-right:calc(var(--space-2) * -1)}
.cx-proj__t{margin:0 0 var(--space-1);font-size:1.25rem;font-weight:600;line-height:1.22;letter-spacing:-.015em;text-wrap:balance}
.cx-proj__d{margin:0 0 var(--space-2);font-size:.875rem;line-height:1.45;color:rgba(242,246,252,.86);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cx-proj__m{margin:0;font-size:.8125rem;color:rgba(242,246,252,.8);font-variant-numeric:tabular-nums}
.cx-art{fill:none;stroke:rgba(220,220,224,.24);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.cx-art--thin{stroke-width:1;stroke:rgba(220,220,224,.16)}
.cx-art-fill{fill:rgba(220,220,224,.07)}

/* List */
.cx-list{display:flex;flex-direction:column;width:100%;border-radius:var(--radius-xl);background:var(--surface-1);border:1px solid var(--line)}
.cx-row{position:relative;display:flex;align-items:center;gap:var(--space-4);min-height:4.5rem;padding:var(--space-3) var(--space-2) var(--space-3) var(--space-4);transition:background-color 180ms ease}
.cx-list > .cx-row+.cx-row{border-top:1px solid var(--line)}
.cx-list > .cx-row:first-child{border-top-left-radius:19px;border-top-right-radius:19px}
.cx-list > .cx-row:last-child{border-bottom-left-radius:19px;border-bottom-right-radius:19px}
.cx-row__body{flex:1;min-width:0}
.cx-row__t{margin:0 0 2px;font-size:1rem;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cx-row__m{margin:0;font-size:.875rem;color:var(--ink-subtle);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cx-row__trail{position:relative;z-index:1;display:flex;align-items:center;gap:var(--space-1)}
@container (max-width:30rem){.cx-row__trail .cx-tag{display:none}}
.cx-list{container-type:inline-size}

/* Studio tiles, outputs, suggestions, empty state */
.cx-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,9.5rem),1fr));gap:var(--space-2);width:100%}
.cx-tile{appearance:none;border:0;margin:0;cursor:pointer;display:flex;align-items:center;gap:var(--space-2);width:100%;min-width:0;min-height:var(--control-lg);padding:var(--space-1) var(--space-3) var(--space-1) var(--space-2);border-radius:var(--radius-lg);background:var(--surface-2);font-size:.8125rem;font-weight:500;color:var(--ink);text-align:left;transition:background-color 160ms ease,transform 160ms var(--cx-ease-out)}
.cx-tile:active{transform:scale(.97)}
.cx-tile__l{flex:1;min-width:0;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.cx-out{display:grid;grid-template-columns:28px minmax(0,1fr) auto;align-items:center;gap:var(--space-3);width:100%;min-height:3.5rem;padding:var(--space-2) 0 var(--space-2) var(--space-2);border-radius:var(--radius-md);transition:background-color 160ms ease}
.cx-out__t{font-size:.875rem;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cx-out__m{font-size:.75rem;color:var(--ink-subtle);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cx-out__a{display:flex;align-items:center}
.cx-out.is-pending{position:relative;overflow:hidden;isolation:isolate}
.cx-out.is-pending::after{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(100deg,transparent 15%,var(--focus-halo) 50%,transparent 85%);transform:translateX(-100%);animation:cx-shimmer 1.6s linear infinite}
.cx-out.is-pending .cx-out__t{color:var(--ink-muted)}
.cx-sug{appearance:none;margin:0;cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;gap:var(--space-4);min-height:8.25rem;padding:var(--space-5) var(--space-5) var(--space-4);border-radius:var(--radius-xl);background:var(--surface-1);border:1px solid var(--line);font-size:.875rem;line-height:1.55;color:var(--ink);text-align:left;transition:background-color 180ms ease,border-color 180ms ease,transform 160ms var(--cx-ease-out)}
.cx-sug:active{transform:scale(.985)}
.cx-sug .cx-ic{color:var(--ink-muted)}
.cx-sugs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr));gap:var(--space-3)}
.cx-empty{display:flex;flex-direction:column;align-items:center;gap:var(--space-3);width:100%;padding:var(--space-10) var(--space-6);border-radius:var(--radius-2xl);border:1.5px dashed var(--line-strong);text-align:center;color:var(--ink-muted);text-wrap:balance}
.cx-empty > .cx-ic{color:var(--ink-muted)}
.cx-empty h3{margin:0;font-size:1.125rem;font-weight:600;color:var(--ink);letter-spacing:-.01em}
.cx-empty p{margin:0;max-width:24rem;font-size:.875rem;line-height:1.5}
.cx-empty .cx-btn{margin-top:var(--space-2)}
@media (max-width:600px){.cx-empty{padding:var(--space-8) var(--space-4)}}

/* Hover only where a real pointer can hover */
@media (hover:hover) and (pointer:fine){
  .cx-tag__x:hover{background:var(--hover);color:var(--ink)}
  .cx-chip--add:hover{border-color:var(--ink-subtle);color:var(--ink)}
  .cx-btn--primary:hover:not(:disabled),.cx-send:hover:not(:disabled){background:var(--primary-hover)}
  .cx-btn--tonal:hover:not(:disabled){background:var(--surface-3)}
  .cx-btn--ghost:hover:not(:disabled),.cx-iconbtn:hover:not(:disabled){background:var(--hover);color:var(--ink)}
  .cx-iconbtn--round:hover:not(:disabled){background:var(--surface-3)}
  .cx-proj__top .cx-iconbtn:hover{background:rgba(255,255,255,.14);color:#FFFFFF}
  .cx-chip:hover:not(:disabled){color:var(--ink);border-color:var(--line-focus)}
  .cx-seg button:not([aria-pressed="true"]):hover,.cx-tab:not([aria-pressed="true"]):hover{background:var(--hover);color:var(--ink)}
  .cx-opt:not([aria-checked="true"]):hover{border-color:var(--line-focus);background:var(--hover)}
  .cx-opts--compact .cx-opt:not([aria-checked="true"]):hover{background:var(--surface-3)}
  .cx-check:hover:not(:disabled),.cx-radio:hover:not(:disabled),.cx-menu__item:hover,.cx-out:hover{background:var(--hover)}
  .cx-nbcard:hover,.cx-sug:hover{background:var(--surface-2);border-color:var(--line-strong)}
  .cx-row:hover{background:var(--surface-2)}
  .cx-tile:hover{background:var(--surface-3)}
  .cx-proj:hover .cx-proj__art{transform:scale(1.045)}
  .cx-drop:hover{border-color:var(--accent)}
  .cx-img:not([aria-checked="true"]):hover .cx-img__art{box-shadow:0 0 0 1px var(--line-focus)}
}
/* Touch: every control reaches the 44px target */
@media (pointer:coarse){
  .cx-btn,.cx-chip,.cx-seg button,.cx-tab,.cx-research__row .cx-chip{min-height:var(--touch-target)}
  .cx-iconbtn{width:var(--touch-target);height:var(--touch-target)}
}
@media (prefers-reduced-motion:reduce){
  .cx-btn:active,.cx-iconbtn:active,.cx-chip:active,.cx-tab:active,.cx-opt:active,.cx-nbcard:active,.cx-proj:active,.cx-tile:active,.cx-sug:active,.cx-send:active,.cx-img:active .cx-img__art,.cx-drop.is-over{transform:none}
  .cx-scrim__slot{animation:cx-fade 180ms ease both}
  .cx-scrim.is-closing .cx-scrim__slot{animation:cx-fade-out 150ms ease both}
  .cx-menu,.cx-toast,.cx-tip,.cx-seg button[aria-pressed="true"] .cx-seg__ck,.cx-img__ck{animation:cx-fade 140ms ease both}
  .cx-proj__art,.cx-switch::after{transition:none}
  .cx-skel::after,.cx-shimmer::after,.cx-out.is-pending::after{animation:none}
}
@media (prefers-reduced-transparency:reduce){
  .cx-appbar{background:var(--bg);-webkit-backdrop-filter:none;backdrop-filter:none}
  .cx-scrim{background:rgba(6,8,12,.88);-webkit-backdrop-filter:none;backdrop-filter:none}
}
@media (prefers-contrast:more){
  .cx-chip,.cx-nbcard,.cx-sug,.cx-panel,.cx-list,.cx-composer,.cx-research{border-color:rgba(200,210,230,.6)}
  .cx-tile,.cx-opts--compact .cx-opt{box-shadow:inset 0 0 0 1px rgba(200,210,230,.6)}
  .cx-appicon{box-shadow:0 0 0 1px rgba(255,255,255,.5)}
}

```
