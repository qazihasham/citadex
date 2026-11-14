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
`

export function installSceneStyles(documentRef: Document = document): void {
  if (documentRef.getElementById('citadex-scene-styles')) return
  const style = documentRef.createElement('style')
  style.id = 'citadex-scene-styles'
  style.textContent = fontFaceCss + '\n' + artifactThemeCss + '\n' + sceneCss
  documentRef.head.append(style)
}
