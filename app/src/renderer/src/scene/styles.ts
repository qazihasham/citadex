import { artifactThemeCss } from './themes'
import { fontFaceCss } from './fonts'

// Inline Artifact styles keep Scene documents self-contained, without importing
// a stylesheet from TypeScript or changing the app chrome's global stylesheet.
const sceneCss = `
.scene, .scene * { box-sizing: border-box; }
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
.scene-citation { color: var(--at-ink-muted); font-size: var(--at-text-caption); vertical-align: baseline; }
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
`

export function installSceneStyles(documentRef: Document = document): void {
  if (documentRef.getElementById('citadex-scene-styles')) return
  const style = documentRef.createElement('style')
  style.id = 'citadex-scene-styles'
  style.textContent = fontFaceCss + '\n' + artifactThemeCss + '\n' + sceneCss
  documentRef.head.append(style)
}
