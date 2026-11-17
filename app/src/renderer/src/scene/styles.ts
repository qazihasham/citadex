import { artifactThemeCss } from './themes'
import { fontFaceCss } from './fonts'

// Inline Artifact styles keep Scene documents self-contained, without importing
// a stylesheet from TypeScript or changing the app chrome's global stylesheet.
const sceneCss = `
.scene, .scene * { box-sizing: border-box; }
.scene-source-page, .scene-source-page * { box-sizing: border-box; }
.scene-source-page { position: relative; overflow: hidden; background: var(--at-source-matte); }
.scene-source-image { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; }
.scene-source-page .scene-code-highlight, .scene[data-layout="SourcePage"] .scene-code-highlight { left: auto; right: auto; background: var(--at-source-highlight); }
.scene[data-layout="SourcePage"] { display: block; padding: 0; background: var(--at-source-matte); }
.scene-source-slide .scene-source-image { inset: auto; width: auto; height: auto; }
.scene-source-span { position: absolute; }
.scene-source-citations { position: absolute; margin: 0; padding: 0 var(--at-safe-x) var(--at-gap-bullet); display: flex; align-items: flex-end; justify-content: center; gap: var(--at-gap-bullet); color: var(--at-paper); font-size: var(--at-text-caption); line-height: var(--at-leading-body); }
.scene-source-citations .scene-citation { color: inherit; }
.scene[data-layout="SourcePage"] .scene-code-emphasis { stroke: var(--at-laser); }
.scene-source-page .scene-code-emphasis { stroke: var(--at-laser); }
.scene { position: relative; display: grid; overflow: hidden; padding: var(--at-safe-y) var(--at-safe-x); background: var(--at-paper); color: var(--at-ink); font-family: var(--at-font-body); font-weight: var(--at-weight-body); }
.scene[data-aspect="landscape"] { align-items: center; column-gap: var(--at-gap-column); }
.scene[data-aspect="portrait"] { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto auto; align-content: center; }
.scene-copy { min-width: 0; display: flex; flex-direction: column; }
.scene-heading, .scene-bullets { min-width: 0; overflow-wrap: anywhere; }
.scene[data-aspect="portrait"] .scene-copy { display: contents; }
.scene[data-aspect="portrait"] .scene-heading { grid-row: 1; margin-bottom: var(--at-gap-title); }
.scene[data-aspect="portrait"] .scene-media { grid-row: 2; margin-bottom: var(--at-gap-column); }
.scene[data-aspect="portrait"] .scene-bullets { grid-row: 3; }
.scene[data-aspect="portrait"]:not(.has-media) .scene-bullets { grid-row: 2; }
.scene[data-aspect="portrait"] .scene-title { margin-bottom: 0; }
.scene-kicker { margin: 0 0 var(--at-gap-bullet); color: var(--at-ink-muted); font-size: var(--at-text-kicker); }
.scene-title { min-width: 0; margin: 0 0 var(--at-gap-title); font-family: var(--at-font-display); font-size: var(--at-text-title); font-weight: var(--at-weight-title); line-height: var(--at-leading-title); overflow-wrap: anywhere; }
.scene-title-rule { width: var(--at-gap-column); height: var(--at-stroke); margin-bottom: var(--at-gap-item); background: var(--at-accent); }
.scene-bullets { display: flex; flex-direction: column; gap: var(--at-gap-bullet); margin: 0; padding: 0; list-style: none; font-size: var(--at-text-bullet); line-height: var(--at-leading-body); }
.scene-bullet { position: relative; padding-left: var(--at-bullet-indent); }
.scene-bullet::before { position: absolute; left: 0; top: calc(var(--at-text-bullet) / 2); width: calc(var(--at-bullet-indent) / 2); height: var(--at-stroke); background: var(--at-accent); clip-path: polygon(0 25%, 100% 0, 98% 75%, 3% 100%); content: ""; }
.scene-sub-bullets { margin-top: var(--at-gap-bullet); }
.scene strong { font-weight: var(--at-weight-strong); }
.scene-citation { color: var(--at-ink-muted); font-family: var(--at-font-body); font-size: var(--at-text-caption); font-weight: var(--at-weight-body); vertical-align: baseline; white-space: nowrap; }
.scene-highlight { display: inline-block; position: relative; max-width: 100%; vertical-align: bottom; }
.scene-highlight-sweep { position: absolute; inset: 0; background: var(--at-highlight); }
.scene-highlight-text { position: relative; }
.scene-media { margin: 0; min-width: 0; min-height: 0; position: relative; align-self: center; justify-self: center; border-radius: var(--at-radius-frame); box-shadow: var(--at-frame-shadow); }
.scene-image-box { position: relative; }
.scene-media img { display: block; width: 100%; height: 100%; object-fit: contain; }
.scene-illustration img { border-radius: var(--at-radius-frame); }
.scene-figure { background: var(--at-paper-shade); border: calc(var(--at-stroke) / 6) solid var(--at-line); }
.scene-figure img { border-radius: var(--at-radius-frame) var(--at-radius-frame) 0 0; }
.scene-credit { padding: var(--at-gap-bullet); color: var(--at-ink-muted); font-size: var(--at-text-caption); line-height: var(--at-leading-body); overflow-wrap: anywhere; }
.scene-layout { min-width: 0; }
.scene[data-layout="Code"] .scene-copy { display: flex; flex-direction: column; }
.scene[data-layout="Code"] .scene-heading { margin-bottom: 0; }
.scene[data-layout="Code"] .scene-title { margin-bottom: var(--at-gap-title); }
.scene-layout-code { width: 100%; }
.scene-code-card { font-family: var(--at-font-code); font-size: var(--at-text-code); line-height: var(--at-leading-code); }
.scene-code-lines { position: relative; display: grid; grid-template-columns: max-content minmax(0, 1fr); column-gap: var(--at-gap-item); }
.scene-code-line { display: grid; grid-template-columns: subgrid; grid-column: 1 / -1; }
.scene-code-line { position: relative; }
.scene-code-highlight { position: absolute; left: 0; right: 0; background: var(--at-highlight); }
.scene-code-pointer { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.scene-code-laser { fill: var(--at-laser); }
.scene-code-laser-halo { fill: var(--at-laser-halo); }
.scene-code-emphasis { fill: none; stroke: var(--at-accent); stroke-width: var(--at-stroke); }
.scene-code-number { flex-shrink: 0; color: var(--at-ink-muted); text-align: right; }
.scene-code-text { min-width: 0; font: inherit; white-space: pre; overflow-wrap: normal; }
.scene-code-ink { color: var(--at-ink); }
.scene-code-keyword { color: var(--at-accent); }
.scene-code-string { color: var(--at-accent-2); }
.scene-code-comment { color: var(--at-ink-muted); }
.scene-code-credit { margin: var(--at-gap-bullet) 0 0; color: var(--at-ink-muted); font-size: var(--at-text-caption); line-height: var(--at-leading-body); overflow-wrap: anywhere; }
.scene-layout-agenda { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--at-gap-item); }
.scene-agenda-item { display: flex; gap: var(--at-gap-item); margin: 0; font-size: var(--at-text-bullet); }
.scene-agenda-item span:first-child, .scene-divider-number, .scene-number, .scene-number-row-value { color: var(--at-accent); font-family: var(--at-font-display); }
.scene-divider-number { margin: 0; font-size: var(--at-text-divider); }
.scene[data-layout="Section divider"][data-aspect="landscape"] .scene-copy { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; column-gap: var(--at-gap-item); }
.scene[data-layout="Section divider"][data-aspect="landscape"] .scene-heading { grid-column: 2; grid-row: 1; }
.scene[data-layout="Section divider"][data-aspect="landscape"] .scene-layout-section-divider { grid-column: 1; grid-row: 1; }
.scene-title-title { font-size: var(--at-text-hero); }
.scene-layout-two-columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--at-gap-column); }
.scene-column { min-width: 0; padding: var(--at-pad-card); background: var(--at-paper-shade); border: calc(var(--at-stroke) / 6) solid var(--at-line); border-radius: var(--at-radius-frame); }
.scene-column h3 { margin: 0 0 var(--at-gap-item); font-size: var(--at-text-label); font-weight: var(--at-weight-strong); }
.scene-column p { margin: 0 0 var(--at-gap-bullet); font-size: var(--at-text-bullet); }
.scene[data-layout="Statement"] .scene-statement, .scene[data-layout="Question"] .scene-question, .scene[data-layout="Closing"] .scene-closing-takeaway { max-width: var(--at-measure-centred); margin: 0 auto; text-align: center; font-size: var(--at-text-statement); }
.scene-quote-mark { margin: 0; color: var(--at-accent); font-size: var(--at-text-divider); line-height: var(--at-leading-title); }
.scene[data-layout="Quote"] .scene-quote { max-width: var(--at-measure-centred); margin: 0 auto; text-align: center; font-size: var(--at-text-quote); }
.scene-quote-credit { margin: var(--at-gap-item) 0 0; text-align: center; color: var(--at-ink-muted); font-size: var(--at-text-caption); }
.scene[data-layout="Definition"] .scene-definition-term { margin: 0 0 var(--at-gap-item); font-size: var(--at-text-statement); font-weight: var(--at-weight-title); }
.scene-definition { margin: 0; padding: var(--at-pad-card); background: var(--at-paper-shade); border: calc(var(--at-stroke) / 6) solid var(--at-line); border-radius: var(--at-radius-frame); font-size: var(--at-text-bullet); }
.scene-layout-question { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); align-items: center; justify-items: center; }
.scene-question-mark, .scene-question { grid-area: 1 / 1; }
.scene-question-mark { z-index: 0; align-self: center; justify-self: center; margin: 0; color: var(--at-line); font-size: var(--at-text-divider); }
.scene[data-layout="Question"] .scene-question { z-index: 1; max-width: var(--at-measure-centred); margin: 0; text-align: center; font-size: var(--at-text-statement); }
.scene-number { margin: 0; font-size: var(--at-text-number); }
.scene-number, .scene-number-row-value { white-space: nowrap; }
.scene-label { margin: 0; font-size: var(--at-text-label); }
.scene-context, .scene-hero-subtitle { font-size: var(--at-text-bullet); }
.scene-layout-big-number { display: grid; align-items: center; gap: var(--at-gap-column); }
.scene-big-number-landscape { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.scene-big-number-portrait { grid-template-columns: minmax(0, 1fr); justify-items: center; text-align: center; }
.scene-big-number-primary { min-width: 0; }
.scene-big-number-context { margin: 0; }
.scene-layout-number-row { display: flex; gap: var(--at-gap-item); }
.scene-number-item { min-width: 0; flex: 1; text-align: center; }
.scene-number-row-value { margin: 0; font-size: var(--at-text-number-row); }
.scene-centered-copy { display: grid; place-content: center; justify-items: center; }
.scene-centered-layout { display: grid; place-content: center; justify-items: center; width: 100%; text-align: center; }
.scene-layout-statement, .scene-layout-question, .scene-layout-quote, .scene-layout-closing { max-width: var(--at-measure-centred); }
.scene-layout-two-columns { width: 100%; align-self: stretch; }
.scene-columns-wide { width: 100%; }
.scene-layout-agenda:has(.scene-agenda-item:nth-child(5)) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.scene-layout-title { max-width: var(--at-measure-centred); }
.scene[data-aspect="portrait"] .scene-layout-two-columns { grid-template-columns: minmax(0, 1fr); }
.scene[data-aspect="portrait"] .scene-layout-agenda { grid-template-columns: minmax(0, 1fr); }
.scene[data-aspect="portrait"] .scene-layout-number-row { flex-direction: column; }
.scene[data-aspect="portrait"] .scene-divider-number { text-align: center; }
.scene[data-aspect="portrait"] .scene-copy.scene-centered-copy { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto; align-content: center; justify-items: center; height: 100%; }
.scene[data-aspect="portrait"][data-layout="Title"] { align-content: start; }
.scene[data-aspect="portrait"][data-layout="Section divider"] .scene-copy { display: grid; justify-items: center; align-content: center; }
.scene[data-aspect="portrait"][data-layout="Section divider"] .scene-layout-section-divider { grid-row: 1; }
.scene[data-aspect="portrait"][data-layout="Section divider"] .scene-heading { grid-row: 2; text-align: center; }
.scene[data-layout="Statement"], .scene[data-layout="Question"], .scene[data-layout="Quote"], .scene[data-layout="Closing"] { grid-template-rows: minmax(0, 1fr); align-items: stretch; align-content: stretch; }
.scene-layout-text-and-picture, .scene-layout-picture-and-text { display: contents; }
.scene[data-aspect="landscape"][data-layout="Text and picture"] .scene-copy { grid-column: 1; grid-row: 1; }
.scene[data-aspect="landscape"][data-layout="Text and picture"] .scene-media { grid-column: 2; grid-row: 1; }
.scene[data-aspect="landscape"][data-layout="Picture and text"] .scene-media { grid-column: 1; grid-row: 1; }
.scene[data-aspect="landscape"][data-layout="Picture and text"] .scene-copy { grid-column: 2; grid-row: 1; }
.scene[data-layout="Text and picture"] .scene-media, .scene[data-layout="Picture and text"] .scene-media { align-self: center; }
.scene[data-aspect="portrait"][data-layout="Picture and text"] .scene-media { grid-column: 1; grid-row: 2; }
.scene-layout-picture-with-caption { display: contents; }
.scene-picture-caption { grid-column: 1 / -1; margin: var(--at-gap-item) 0 0; color: var(--at-ink-muted); font-size: var(--at-text-caption); text-align: center; }
.scene[data-layout="Picture with caption"] .scene-copy { grid-column: 1 / -1; width: 100%; }
.scene[data-layout="Picture with caption"] .scene-heading { text-align: center; }
.scene[data-layout="Picture with caption"] .scene-media { grid-column: 1 / -1; grid-row: 2; max-width: 100%; }
.scene[data-layout="Picture with caption"] > .scene-picture-caption { grid-column: 1 / -1; grid-row: 3; }
.scene[data-layout="Full picture"] { display: block; padding: 0; }
.scene[data-layout="Full picture"] .scene-media { position: absolute; inset: 0; z-index: 0; width: 100%; height: 100%; border-radius: 0; }
.scene[data-layout="Full picture"] .scene-image-box { width: 100%; height: 100%; }
.scene[data-layout="Full picture"] .scene-media img { object-fit: cover; }
.scene[data-layout="Full picture"] .scene-copy { display: flex; position: absolute; z-index: 1; right: var(--at-safe-x); bottom: var(--at-safe-y); left: var(--at-safe-x); }
.scene-full-picture-band { width: 100%; margin: 0; padding: var(--at-pad-card); background: var(--at-paper); font-family: var(--at-font-display); font-size: var(--at-text-title); font-weight: var(--at-weight-title); line-height: var(--at-leading-title); }
.scene-layout-two-pictures, .scene-layout-picture-grid { position: relative; display: grid; width: 100%; gap: var(--at-gap-item); justify-content: center; }
.scene[data-layout="Picture grid"] .scene-title, .scene[data-layout="Two pictures"] .scene-title { margin-bottom: 0; }
.scene[data-layout="Picture grid"] .scene-heading, .scene[data-layout="Two pictures"] .scene-heading { margin-bottom: var(--at-gap-title); }
.scene-layout-two-pictures { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.scene-layout-picture-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.scene-layout-picture-grid:not(:has(.scene-picture-item:nth-child(4))) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.scene-layout-picture-grid:has(.scene-picture-item:nth-child(4)) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.scene-picture-item { min-width: 0; margin: 0; overflow: hidden; border-radius: var(--at-radius-frame); box-shadow: var(--at-frame-shadow); }
.scene-source-picture-item { background: var(--at-paper-shade); border: calc(var(--at-stroke) / 6) solid var(--at-line); }
.scene-picture-item img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; }
.scene-picture-item figcaption, .scene-grid-size-label { margin: 0; padding: var(--at-gap-bullet); color: var(--at-ink-muted); font-size: var(--at-text-caption); overflow-wrap: anywhere; }
.scene-grid-size-label { position: absolute; visibility: hidden; pointer-events: none; }
.scene-picture-credit { margin: 0; padding: 0 var(--at-gap-bullet) var(--at-gap-bullet); color: var(--at-ink-muted); font-size: var(--at-text-caption); overflow-wrap: anywhere; }
.scene-layout-comparison, .scene-layout-pros-and-cons { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--at-gap-column); width: 100%; }
.scene-relation-card { min-width: 0; padding: var(--at-pad-card); background: var(--at-paper-shade); border: calc(var(--at-stroke) / 6) solid var(--at-line); border-radius: var(--at-radius-frame); }
.scene-relation-card h3 { display: flex; align-items: center; gap: var(--at-gap-item); margin: 0 0 var(--at-gap-item); font-size: var(--at-text-label); font-weight: var(--at-weight-strong); line-height: var(--at-leading-body); }
.scene-relation-card p { margin: 0 0 var(--at-gap-bullet); font-size: var(--at-text-bullet); line-height: var(--at-leading-body); }
.scene-relation-card p:last-child { margin-bottom: 0; }
.scene-layout-comparison { position: relative; }
.scene-layout-comparison::after { position: absolute; top: 0; bottom: 0; left: 50%; border-left: calc(var(--at-stroke) / 6) solid var(--at-line); content: ""; }
.scene-comparison-second { border-left-color: var(--at-line); }
.scene-pros-cons-mark { flex-shrink: 0; color: var(--at-accent-3); font-size: var(--at-text-bullet); font-weight: var(--at-weight-strong); line-height: var(--at-leading-body); }
.scene-cons .scene-pros-cons-mark { color: var(--at-accent-2); }
.scene-layout-steps { display: flex; width: 100%; gap: var(--at-gap-item); }
.scene-step { position: relative; display: flex; min-width: 0; flex: 1; flex-direction: column; align-items: center; gap: var(--at-gap-item); text-align: center; }
.scene-step-number { display: grid; place-items: center; flex-shrink: 0; width: var(--at-text-number-row); height: var(--at-text-number-row); border: var(--at-stroke) solid var(--at-accent); border-radius: var(--at-radius-round); color: var(--at-accent); font-family: var(--at-font-display); font-size: var(--at-text-bullet); font-weight: var(--at-weight-strong); line-height: var(--at-leading-title); }
.scene-step p { margin: 0; font-size: var(--at-text-bullet); line-height: var(--at-leading-body); }
.scene-connector { position: relative; display: block; width: var(--at-gap-column); height: var(--at-text-label); color: var(--at-ink-muted); }
.scene-connector::before { position: absolute; top: 50%; right: 0; left: 0; border-top: var(--at-stroke) solid var(--at-ink-muted); content: ""; }
.scene-connector::after { position: absolute; top: calc(50% - var(--at-stroke)); right: 0; width: var(--at-gap-bullet); height: var(--at-gap-bullet); border-top: var(--at-stroke) solid var(--at-ink-muted); border-right: var(--at-stroke) solid var(--at-ink-muted); transform: rotate(45deg); content: ""; }
.scene-step-connector { position: absolute; top: 0; right: calc(var(--at-gap-column) * -1); }
.scene-layout-timeline { position: relative; display: flex; width: 100%; gap: var(--at-gap-item); }
.scene-layout-timeline::before { position: absolute; top: calc(var(--at-text-label) / 2); right: 0; left: 0; border-top: var(--at-stroke) solid var(--at-ink-muted); content: ""; }
.scene-timeline-point { position: relative; min-width: 0; flex: 1; padding-top: var(--at-gap-column); }
.scene-timeline-dot { position: absolute; top: 0; left: 0; width: var(--at-text-label); aspect-ratio: 1; border: var(--at-stroke) solid var(--at-ink-muted); border-radius: var(--at-radius-round); background: var(--at-paper); }
.scene-timeline-date { margin: 0 0 var(--at-gap-item); color: var(--at-accent); font-size: var(--at-text-label); font-weight: var(--at-weight-strong); line-height: var(--at-leading-body); }
.scene-timeline-point p:last-child { margin: 0; font-size: var(--at-text-bullet); line-height: var(--at-leading-body); }
.scene[data-aspect="landscape"] .scene-layout-timeline { display: grid; grid-template-rows: auto var(--at-text-label) auto; grid-auto-flow: column; }
.scene[data-aspect="landscape"] .scene-layout-timeline::before { position: relative; top: auto; left: auto; right: auto; grid-column: 1 / -1; grid-row: 2; align-self: center; }
.scene[data-aspect="landscape"] .scene-timeline-point { display: grid; grid-template-rows: subgrid; grid-row: 1 / span 3; padding-top: 0; }
.scene[data-aspect="landscape"] .scene-timeline-date { grid-row: 1; margin: 0; }
.scene[data-aspect="landscape"] .scene-timeline-dot { position: relative; grid-row: 2; }
.scene[data-aspect="landscape"] .scene-timeline-point p:last-child { grid-row: 3; }
.scene-layout-cards { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--at-gap-item); width: 100%; }
.scene-info-card { grid-column: span 2; }
.scene-layout-cards:has(.scene-info-card:nth-child(4)) { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.scene-layout-cause-and-effect { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 2fr); align-items: center; gap: var(--at-gap-item); width: 100%; }
.scene-effects { display: grid; gap: var(--at-gap-item); }
.scene-cause, .scene-effect { font-size: var(--at-text-bullet); line-height: var(--at-leading-body); }
.scene-cause-connector { display: grid; align-content: space-around; height: 100%; }
.scene-effect-connector { width: var(--at-gap-column); }
.scene-effect-connector:first-child { transform: rotate(-12deg); }
.scene-effect-connector:last-child { transform: rotate(12deg); }
.scene[data-aspect="portrait"] .scene-layout-picture-grid, .scene[data-aspect="portrait"] .scene-layout-two-pictures { grid-template-columns: minmax(0, 1fr); }
.scene[data-aspect="portrait"] .scene-layout-comparison, .scene[data-aspect="portrait"] .scene-layout-pros-and-cons { grid-template-columns: minmax(0, 1fr); }
.scene[data-aspect="portrait"] .scene-layout-comparison::after { top: 50%; bottom: auto; left: 0; right: 0; border-left: 0; border-top: calc(var(--at-stroke) / 6) solid var(--at-line); }
.scene[data-aspect="portrait"] .scene-layout-steps { flex-direction: column; gap: var(--at-gap-column); }
.scene[data-aspect="portrait"] .scene-step { flex-direction: row; text-align: left; }
.scene[data-aspect="portrait"] .scene-step-connector { top: 100%; right: auto; left: calc((var(--at-text-number-row) - var(--at-text-label)) / 2); width: var(--at-text-label); height: var(--at-gap-column); transform: none; }
.scene[data-aspect="portrait"] :is(.scene-step-connector, .scene-cause-connector)::before { top: var(--at-stroke); bottom: var(--at-stroke); left: 50%; right: auto; border-top: 0; border-left: var(--at-stroke) solid var(--at-ink-muted); }
.scene[data-aspect="portrait"] :is(.scene-step-connector, .scene-cause-connector)::after { top: auto; bottom: var(--at-stroke); right: auto; left: calc((var(--at-text-label) - var(--at-gap-bullet)) / 2); transform: rotate(135deg); }
.scene[data-aspect="portrait"] .scene-layout-timeline { flex-direction: column; }
.scene[data-aspect="portrait"] .scene-layout-timeline::before { top: 0; right: auto; bottom: 0; left: calc(var(--at-text-label) / 2); border-top: 0; border-left: var(--at-stroke) solid var(--at-ink-muted); }
.scene[data-aspect="portrait"] .scene-timeline-point { padding: 0 0 0 calc(var(--at-text-label) + var(--at-gap-item)); }
.scene[data-aspect="portrait"] .scene-timeline-dot { left: 0; }
.scene[data-aspect="portrait"] .scene-layout-cards { grid-template-columns: minmax(0, 1fr); }
.scene[data-aspect="portrait"] .scene-info-card { grid-column: auto; }
.scene[data-aspect="portrait"] .scene-layout-cause-and-effect { grid-template-columns: minmax(0, 1fr); justify-items: stretch; text-align: center; }
.scene[data-aspect="portrait"] .scene-cause-connector { display: block; width: var(--at-text-label); height: var(--at-gap-column); }
.scene[data-aspect="portrait"] .scene-effects { padding-left: var(--at-gap-column); text-align: left; }
.scene[data-aspect="portrait"] .scene-effect-row { position: relative; }
.scene[data-aspect="portrait"] .scene-effect-row::before { position: absolute; left: calc(var(--at-text-label) / 2 - var(--at-gap-column)); top: calc(var(--at-gap-item) * -1); bottom: calc(var(--at-gap-item) * -1); border-left: var(--at-stroke) solid var(--at-ink-muted); content: ""; }
.scene[data-aspect="portrait"] .scene-effect-row:last-child::before { bottom: 50%; }
.scene[data-aspect="portrait"] .scene-effect-connector { position: absolute; top: calc(50% - var(--at-text-label) / 2); left: calc(var(--at-text-label) / 2 - var(--at-gap-column)); width: calc(var(--at-gap-column) - var(--at-text-label) / 2); transform: none; }
`

export function installSceneStyles(documentRef: Document = document): void {
  if (documentRef.getElementById('citadex-scene-styles')) return
  const style = documentRef.createElement('style')
  style.id = 'citadex-scene-styles'
  style.textContent = fontFaceCss + '\n' + artifactThemeCss + '\n' + sceneCss
  documentRef.head.append(style)
}
