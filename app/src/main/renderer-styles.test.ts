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
