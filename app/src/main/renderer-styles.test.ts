import { readFile, readdir } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '@tailwindcss/node'
import { expect, test } from 'vitest'

test('renderer text utilities use defined BRAND roles instead of Tailwind default sizes', async () => {
  const root = fileURLToPath(new URL('../renderer/src', import.meta.url))
  const source = await readFile(join(root, 'global.css'), 'utf8')
  const theme = [...source.matchAll(/@theme[^{}]*\{([^}]+)\}/g)].map(match => match[1]).join('\n')
  const roles = new Set([...theme.matchAll(/--text-([a-z0-9]+(?:-[a-z0-9]+)*):\s*(?!initial)[^;]+;/g)].map(match => match[1]))
  const colours = new Set([...theme.matchAll(/--color-([a-z0-9]+(?:-[a-z0-9]+)*):/g)].map(match => match[1]))
  for (const colour of ['inherit', 'current', 'transparent']) colours.add(colour)
  const otherUtilities = new Set(['left', 'center', 'right', 'justify', 'start', 'end', 'ellipsis', 'clip', 'wrap', 'nowrap', 'balance', 'pretty'])
  const violations: string[] = []
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.tsx')) continue
    const path = join(entry.parentPath, entry.name)
    const contents = await readFile(path, 'utf8')
    for (const match of contents.matchAll(/(?<![\w-])text-([a-z0-9]+(?:-[a-z0-9]+)*)/g)) {
      const utility = match[1]
      if (/^(?:xs|sm|base|lg|xl|\d+xl)$/.test(utility) || (!roles.has(utility) && !colours.has(utility) && !otherUtilities.has(utility))) {
        const line = contents.slice(0, match.index).split('\n').length
        violations.push(`${relative(root, path)}:${line}: text-${utility}`)
      }
    }
  }
  expect(violations).toEqual([])
})

test('emits every BRAND text role with its reference size, leading, weight and tracking', async () => {
  const path = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const source = await readFile(path, 'utf8')
  const theme = [...source.matchAll(/@theme[^{}]*\{([^}]+)\}/g)].map(match => match[1]).join('\n')
  const roles = [
    ['display', '2.5rem', '1.1', '600', '-0.022em'],
    ['page-title', '1.625rem', '1.2', '600', '-0.018em'],
    ['sheet-title', '1.25rem', '1.3', '600', '-0.012em'],
    ['project-title', '1.25rem', '1.22', '600', '-0.015em'],
    ['card-title', '1.125rem', '1.3', '500', '-0.01em'],
    ['panel-title', '1rem', '1.3', '600', '-0.008em'],
    ['body-lg', '1.0625rem', '1.65', '400'],
    ['body', '0.9375rem', '1.5', '400'],
    ['label', '0.875rem', '1.35', '500'],
    ['meta', '0.8125rem', '1.45', '400'],
    ['caption', '0.75rem', '1.35', '500', '0.005em'],
    ['overline', '0.75rem', '1.3', '600', '0.06em'],
    ['badge', '0.6875rem', '1', '600', '0.02em'],
  ]
  const compiler = await compile(source, { base: dirname(path), onDependency: () => {} })
  const css = compiler.build(roles.map(([role]) => `text-${role}`))

  for (const [role, size, leading, weight, tracking] of roles) {
    expect(theme).toContain(`--text-${role}: ${size};`)
    expect(theme).toContain(`--text-${role}--line-height: ${leading};`)
    expect(theme).toContain(`--text-${role}--font-weight: ${weight};`)
    if (tracking) expect(theme).toContain(`--text-${role}--letter-spacing: ${tracking};`)
    const rule = css.match(new RegExp(`\\.text-${role} \\{([^}]+)\\}`))?.[1]
    expect(rule, role).toContain(`font-size: ${size};`)
    expect(rule, role).toContain(`line-height: var(--tw-leading, ${leading});`)
    expect(rule, role).toContain(`font-weight: var(--tw-font-weight, ${weight});`)
    if (tracking) expect(rule, role).toContain(`letter-spacing: var(--tw-tracking, ${tracking});`)
  }
})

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

test('all scroll directions reserve a stable gutter and use the token-based thin scrollbar', async () => {
  const path = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const compiler = await compile(await readFile(path, 'utf8'), { base: dirname(path), onDependency: () => {} })
  const utilities = ['overflow-auto', 'overflow-x-auto', 'overflow-y-auto', 'overflow-scroll', 'overflow-x-scroll', 'overflow-y-scroll']
  const css = compiler.build(utilities)
  for (const utility of utilities) {
    const rule = css.match(new RegExp(`\\.${utility} \\{([^}]+)\\}`))?.[1]
    expect(rule, utility).toContain('scrollbar-gutter: stable;')
  }
  expect(css).toMatch(/html,\s*textarea,\s*\[data-radix-select-viewport\]\s*\{\s*scrollbar-gutter: stable;/)
  expect(css).toContain('scrollbar-width: thin;')
  expect(css).toContain('scrollbar-color: var(--line-strong) transparent;')
  // Chromium's standard scrollbar properties otherwise override the WebKit thumb border.
  expect(css).toMatch(/@supports selector\(::-webkit-scrollbar\)[\s\S]*?scrollbar-width: auto;\s*scrollbar-color: auto;/)
  expect(css).toMatch(/::-webkit-scrollbar\s*\{\s*width: var\(--space-2\);\s*height: var\(--space-2\);/)
  expect(css).toMatch(/::-webkit-scrollbar-button\s*\{\s*display: none;/)
  expect(css).toMatch(/::-webkit-scrollbar-track,\s*::-webkit-scrollbar-corner\s*\{\s*background: transparent;/)
  expect(css).toMatch(/::-webkit-scrollbar-thumb\s*\{[^}]*background-color: var\(--line-strong\);[^}]*background-clip: padding-box;[^}]*border: calc\(var\(--space-1\) \/ 2\) solid transparent;[^}]*border-radius: var\(--radius-pill\);/)
  expect(css).toMatch(/@media \(hover: hover\) and \(pointer: fine\)\s*\{\s*::-webkit-scrollbar-thumb:hover\s*\{\s*background-color: var\(--ink-subtle\);/)
})
