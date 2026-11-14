import spec from '../../../../../design-system/artifact-themes/tokens.css.md?raw'
import { expect, it } from 'vitest'
import { artifactThemeCss } from './themes'

it('ports the shared, eight-theme and portrait tokens exactly from the Artifact theme specification', () => {
  const expected = spec.match(/```css\r?\n([\s\S]*?)\r?\n```/)?.[1]
  expect(artifactThemeCss.replaceAll('\r\n', '\n')).toBe(expected?.replaceAll('\r\n', '\n'))
})
