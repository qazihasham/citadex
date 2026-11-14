import type { ThemeValues } from './deck'

export type ArtifactTheme = {
  id: string
  name: string
  description: string
  tokens: Record<string, string>
  defaultIllustrationStyle: string
  illustrationPalette: string
  builtin: boolean
}

export type IllustrationStyle = {
  id: string
  name: string
  phrase: string
  sheet: string | null
  builtin: boolean
}

export interface ThemeSnapshot extends ThemeValues {
  id: string
  name: string
  illustrationStyle: string
  illustrationPalette: string
}

export type StyleSnapshot = {
  id: string
  name: string
  phrase: string
  sheet: string | null
}

export type ArtifactSnapshot = { theme: ThemeSnapshot; style: StyleSnapshot }

export const artifactThemeChannels = {
  listThemes: 'artifact-themes:list', getTheme: 'artifact-themes:get', updateTheme: 'artifact-themes:update',
  restoreTheme: 'artifact-themes:restore', createTheme: 'artifact-themes:create', renameTheme: 'artifact-themes:rename',
  restoreIllustrationPalette: 'artifact-themes:restore-illustration-palette',
  deleteTheme: 'artifact-themes:delete', getDefaultTheme: 'artifact-themes:get-default', setDefaultTheme: 'artifact-themes:set-default',
  listStyles: 'illustration-styles:list', getStyle: 'illustration-styles:get', updateStyle: 'illustration-styles:update',
  restoreStyle: 'illustration-styles:restore', createStyle: 'illustration-styles:create', renameStyle: 'illustration-styles:rename',
  deleteStyle: 'illustration-styles:delete', snapshot: 'artifact-themes:snapshot', canDrawSample: 'illustration:can-draw-sample', drawSample: 'illustration:draw-sample',
} as const
