import { readFile } from 'node:fs/promises'
import { dirname, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { build } from 'vite'
import { expect, test } from 'vitest'

test('KaTeX fonts are bundled local URLs allowed by the renderer CSP, with no network fetch', async () => {
  const html = await readFile(new URL('../renderer/index.html', import.meta.url), 'utf8')
  const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)?.[1] ?? ''
  expect(policy).toContain("font-src 'self';")
  const input = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const bundle = await build({
    configFile: false,
    root: dirname(input),
    base: './',
    logLevel: 'silent',
    plugins: [tailwindcss()],
    build: { write: false, assetsInlineLimit: 0, cssMinify: false, rolldownOptions: { input } },
  })
  if (!('output' in bundle)) throw new Error('Expected a single renderer CSS bundle')
  const css = bundle.output.find(asset => asset.type === 'asset' && asset.fileName.endsWith('.css'))
  if (!css || css.type !== 'asset') throw new Error('Missing renderer CSS')
  const fonts = [...String(css.source).matchAll(/@font-face\s*\{([^}]+)\}/g)]
    .filter(match => match[1].includes('KaTeX'))
    .flatMap(match => [...match[1].matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(url => url[1]))
  expect(fonts.length).toBeGreaterThan(0)
  for (const url of fonts) {
    expect(url).not.toMatch(/^(?:[a-z]+:|\/\/)/i)
    const localAsset = posix.normalize(posix.join(posix.dirname(css.fileName), url))
    expect(bundle.output.some(asset => asset.fileName === localAsset), url).toBe(true)
  }
})
