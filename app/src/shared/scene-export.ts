import type { SlideLayout } from './deck'

/** Scene canvas pixels, measured after local fonts and pictures have loaded. */
export type SceneBox = { x: number; y: number; width: number; height: number }
export type SceneTextRun = { text: string; fontFamily: string; fontSize: number; fontWeight: number; color: string; italic: boolean }
export type SceneElement =
  | { type: 'text'; box: SceneBox; runs: SceneTextRun[]; lineSpacing?: number; align?: 'left' | 'center' | 'right' | 'justify' }
  | { type: 'picture'; box: SceneBox; src: string; fit: 'contain' | 'cover'; naturalWidth: number; naturalHeight: number; credit: string; alt: string }
  | { type: 'shape'; box: SceneBox; fill?: string; fillTransparency?: number; line?: string; lineWidth: number; radius: number; kind?: 'line'; rotate?: number }
export type ScenePageManifest = { layout: SlideLayout; width: number; height: number; background: string; notes: string; elements: SceneElement[] }

// Export units specified by CIT-227: 1920 × 1080 → 13⅓ × 7½ inches.
export const scenePixelsPerInch = 144
