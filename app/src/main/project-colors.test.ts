import { readFile } from 'node:fs/promises'
import { expect, test } from 'vitest'

const previousPalette = {
  ruby: '#8D1828', copper: '#7E390B', bronze: '#6E540A', moss: '#3E5E0E', pine: '#0A553D',
  ocean: '#005675', violet: '#58307F', plum: '#7F3E7A', wine: '#662542', cocoa: '#583A32',
}

function linearRgb(hex: string) {
  return [1, 3, 5].map(offset => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
}

function oklab(hex: string) {
  const [r, g, b] = linearRgb(hex)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

const reference = await readFile(new URL('../../../design-system/reference/tokens.css.md', import.meta.url), 'utf8')
const colors = new Map([...reference.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/gi)].map(match => [match[1], match[2].toUpperCase()]))

test.each(Object.entries(previousPalette))('project-%s gains subtle saturation while retaining its hue and contrast', (name, previous) => {
  const hex = colors.get(`project-${name}`)!
  const [lightness, a, b] = oklab(hex)
  const [oldLightness, oldA, oldB] = oklab(previous)
  const chromaRatio = Math.hypot(a, b) / Math.hypot(oldA, oldB)
  const hueDelta = Math.abs(Math.atan2(b, a) - Math.atan2(oldB, oldA)) * 180 / Math.PI

  expect(chromaRatio).toBeGreaterThan(1.015)
  expect(chromaRatio).toBeLessThan(1.13)
  expect(Math.min(hueDelta, 360 - hueDelta)).toBeLessThan(5)
  expect(lightness).toBeGreaterThanOrEqual(oldLightness)
  expect(lightness - oldLightness).toBeLessThan(0.018)

  const [r, g, blue] = linearRgb(hex)
  expect(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * blue + 0.05)).toBeGreaterThanOrEqual(7)
  for (const token of ['cobalt', 'indigo', 'berry', 'teal', 'brick', 'forest', 'amber', 'gold', 'slate', 'primary', 'primary-hover', 'accent', 'success', 'warning', 'danger', 'danger-fill']) {
    const other = oklab(colors.get(token)!)
    expect(Math.hypot(lightness - other[0], a - other[1], b - other[2]), token).toBeGreaterThanOrEqual(0.06)
  }
})

test('Project colours agree across the design references and renderer, including the neutral fallback', async () => {
  const jsonReference = await readFile(new URL('../../../design-system/reference/tokens.json.md', import.meta.url), 'utf8')
  const data: { color: { tokens: { name: string; value: string }[] } } = JSON.parse(jsonReference.match(/```json\s*([\s\S]*?)```/)![1])
  const sources = await Promise.all([
    readFile(new URL('../../../design-system/reference/citadex.css.md', import.meta.url), 'utf8'),
    readFile(new URL('../renderer/src/global.css', import.meta.url), 'utf8'),
  ])
  const projectColors = data.color.tokens.filter(token => token.name.startsWith('project-'))
  expect(projectColors.map(token => token.name).sort()).toEqual([...Object.keys(previousPalette).map(name => `project-${name}`), 'project-none'].sort())
  expect(colors.get('project-none')).toBe('#525048')
  for (const { name, value } of projectColors) {
    expect(colors.get(name), name).toBe(value.toUpperCase())
    for (const source of sources) {
      const valueInSource = source.match(new RegExp(`--${name}:\\s*(#[\\da-f]{6});`, 'i'))?.[1]
      expect(valueInSource?.toUpperCase(), name).toBe(value.toUpperCase())
    }
  }
})
