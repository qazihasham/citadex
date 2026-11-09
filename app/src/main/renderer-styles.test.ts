import { readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '@tailwindcss/node'
import { expect, test } from 'vitest'

test('emits responsive AppBar search utilities with a full-width, left-aligned compact layout', async () => {
  const path = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const compiler = await compile(await readFile(path, 'utf8'), { base: dirname(path), onDependency: () => {} })
  const css = compiler.build(['app-bar-search', 'max-medium:app-bar-search', 'max-compact:app-bar-search'])
  expect(css).toContain('.max-medium\\:app-bar-search')
  expect(css).toContain('.max-compact\\:app-bar-search')
  expect(css).toContain('@media (width < 1024px)')
  expect(css).toMatch(/@media \(width < 600px\)\s*\{\s*width: 100%;\s*justify-content: flex-start;/)
  expect(css).toMatch(/& > \*\s*\{\s*width: 100%;/)
})

test('the SourceViewer header switches rows using its own 640px container width', async () => {
  const path = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const component = await readFile(new URL('../renderer/src/components/SourceViewer.tsx', import.meta.url), 'utf8')
  const classes = [...component.matchAll(/className="([^"]+)"/g)].flatMap(match => match[1].split(/\s+/))
  const compiler = await compile(await readFile(path, 'utf8'), { base: dirname(path), onDependency: () => {} })
  const css = compiler.build(classes)

  expect(css).toContain('container-name: source-viewer')
  expect(css).toMatch(/@container source-viewer \(width >= 40rem\)\s*\{[\s\S]*?flex-direction: row;/)
  expect(css).toContain('flex-direction: column;')
  expect(css).toContain('flex-wrap: wrap;')
})
