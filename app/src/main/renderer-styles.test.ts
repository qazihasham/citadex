import { readFile, readdir } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '@tailwindcss/node'
import ts from 'typescript'
import { expect, test } from 'vitest'

test('Dialog callers use explicit named sizes without width overrides', async () => {
  const root = fileURLToPath(new URL('../renderer/src', import.meta.url))
  const violations: string[] = []
  let dialogs = 0
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.tsx') || entry.name.includes('.test.')) continue
    const path = join(entry.parentPath, entry.name)
    const file = ts.createSourceFile(path, await readFile(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    function visit(node: ts.Node) {
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(file) === 'Dialog') {
        dialogs++
        const attributes = node.attributes.properties.filter(ts.isJsxAttribute)
        if (attributes.some(property => property.name.getText(file) === 'width')) violations.push(`${relative(root, path)}: width override`)
        if (!attributes.some(property => property.name.getText(file) === 'size')) violations.push(`${relative(root, path)}: missing size`)
      }
      ts.forEachChild(node, visit)
    }
    visit(file)
  }
  expect(dialogs).toBeGreaterThan(0)
  expect(violations).toEqual([])
})

test('shared Dialog styles compile from the width, inset, gap, radius and title tokens', async () => {
  const path = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const compiler = await compile(await readFile(path, 'utf8'), { base: dirname(path), onDependency: () => {} })
  const css = compiler.build(['max-w-dialog-sm', 'max-w-dialog-md', 'max-w-dialog-lg', 'compact:dialog-inset', 'gap-dialog-gap', 'pb-dialog-inset', 'dialog-surface', 'text-dialog-title', 'size-control-sm', 'max-compact:max-w-none', 'max-compact:rounded-b-none'])
  for (const [utility, property, value] of [
    ['max-w-dialog-sm', 'max-width', 'var(--dialog-w-sm)'],
    ['max-w-dialog-md', 'max-width', 'var(--dialog-w-md)'],
    ['max-w-dialog-lg', 'max-width', 'var(--dialog-w-lg)'],
    ['gap-dialog-gap', 'gap', 'var(--dialog-gap)'],
    ['pb-dialog-inset', 'padding-bottom', 'var(--dialog-inset)'],
    ['dialog-surface', 'border-radius', 'var(--dialog-radius)'],
    ['text-dialog-title', 'font-size', 'var(--type-dialog-title-size)'],
    ['text-dialog-title', 'line-height', 'var(--tw-leading, var(--type-dialog-title-leading))'],
    ['text-dialog-title', 'font-weight', 'var(--tw-font-weight, var(--type-dialog-title-weight))'],
    ['text-dialog-title', 'letter-spacing', 'var(--tw-tracking, var(--type-dialog-title-tracking))'],
    ['size-control-sm', 'width', 'var(--control-sm)'],
    ['size-control-sm', 'height', 'var(--control-sm)'],
  ]) {
    const rule = css.match(new RegExp(`\\.${utility} \\{([^}]+)\\}`))?.[1]
    expect(rule, utility).toContain(`${property}: ${value};`)
  }
  const compactInset = css.match(/@media \(width >= 600px\)\s*\{\s*\.compact\\:dialog-inset\s*\{([^}]+)\}/)?.[1]
  expect(compactInset).toContain('padding-inline: var(--dialog-inset);')
  const compactWidth = css.match(/@media \(width < 600px\)\s*\{\s*\.max-compact\\:max-w-none\s*\{([^}]+)\}/)?.[1]
  expect(compactWidth).toContain('max-width: none;')
  expect(css).toContain('border-bottom-right-radius: 0;')
  expect(css).toContain('border-bottom-left-radius: 0;')
})

test('side Sheet styles use drawer tokens and fade when motion is reduced', async () => {
  const path = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const compiler = await compile(await readFile(path, 'utf8'), { base: dirname(path), onDependency: () => {} })
  const css = compiler.build(['max-w-drawer', 'max-compact:max-w-none', 'drawer-position', 'drawer-surface', 'drawer-motion'])
  expect(css).toContain('max-width: var(--drawer-w);')
  expect(css).toContain('top: var(--appbar-bottom, 0);')
  expect(css).toContain('height: calc(100dvh - var(--appbar-bottom, 0));')
  expect(css).toContain('background-color: var(--surface-sheet);')
  expect(css).toContain('box-shadow: var(--shadow-sheet);')
  expect(css).toContain('border-radius: var(--radius-3xl) 0 0 var(--radius-3xl);')
  expect(css).toContain('drawer-enter var(--dur-dialog-in) var(--ease-drawer) both')
  expect(css).toContain('drawer-leave var(--dur-dialog-out) var(--ease-out) both')
  for (const name of ['drawer-enter', 'drawer-leave']) {
    const keyframes = css.match(new RegExp(`@keyframes ${name}\\s*\\{[\\s\\S]*?\\n\\}`))?.[0]
    expect(keyframes).toContain('translateX(100%)')
    expect(keyframes).toContain('translateX(0)')
    expect(keyframes).not.toContain('opacity')
  }
  expect(css).toContain('@media (prefers-reduced-motion: reduce)')
  expect(css).toContain('drawer-fade-in var(--dur-fade) var(--ease-standard) both')
  expect(css).toContain('drawer-fade-out var(--dur-fade) var(--ease-standard) both')
})

test('renderer CSP allows local and citadex-media images while denying other defaults', async () => {
  const source = await readFile(new URL('../renderer/index.html', import.meta.url), 'utf8')
  const policy = source.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)?.[1] ?? ''
  expect(policy).toContain("img-src 'self' citadex-media:")
  expect(policy).toContain("default-src 'none'")
})

test('global renderer rules use tokens for colours, dimensions and motion', async () => {
  const source = (await readFile(new URL('../renderer/src/global.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '')
  const outsideRoot = source.replace(/:root\b[^{}]*\{[^{}]*\}/g, '')
  expect(outsideRoot.match(/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(/gi) ?? []).toEqual([])
  const rules = outsideRoot.replace(/@theme\b[^{}]*\{[^{}]*\}/g, '')
  const violations = rules.split('\n').flatMap((line, index) => {
    const values = line.match(/(?<![\w-])-?(?:\d*\.)?\d+(?:px|rem|em|ms|s)\b|cubic-bezier\(/g) ?? []
    return values.map(value => `line ${index + 1}: ${value}`)
  })
  expect(violations).toEqual([])
  expect(rules).not.toMatch(/scale\(\s*\.?0?\.(?:\d+)\s*\)/)
  expect(rules).not.toMatch(/@media\s*\([^)]*(?:min|max)-width/)
  expect(rules).not.toMatch(/(?:animation|transition)[^:;{}]*:[^;{}]*(?<![\w-])(?:linear|ease(?:-in|-out|-in-out)?)(?![\w-])/)
})

test('the renderer defines every added design token with its reference value', async () => {
  const source = await readFile(new URL('../renderer/src/global.css', import.meta.url), 'utf8')
  const reference = await readFile(new URL('../../../design-system/reference/tokens.css.md', import.meta.url), 'utf8')
  const root = source.match(/:root,[^{]+\{([^}]+)\}/)?.[1] ?? ''
  const referenceRoot = reference.match(/:root\s*\{([^}]+)\}/)?.[1] ?? ''
  const declarations = new Map([...root.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(match => [match[1], match[2]]))
  const tokens = [...referenceRoot.matchAll(/(--(?:bp-|type-|dur-|ease-|ring-|weight-|icon-|shimmer-|page-|press-|pop-from-|dialog-from-|check-from-)[\w-]+|--(?:hairline|menu-w|popover-w|host-container|source-viewer-wide|stagger)):\s*([^;]+);/g)]
  expect(tokens.length).toBeGreaterThan(90)
  for (const [, token, value] of tokens) expect(declarations.get(token), token).toBe(value)
})

test('the renderer defines every M2 token with its reference value and exposes it through Tailwind', async () => {
  const path = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const source = await readFile(path, 'utf8')
  const reference = await readFile(new URL('../../../design-system/reference/tokens.css.md', import.meta.url), 'utf8')
  const root = source.match(/:root,\s*\[data-theme='dark'\]\s*\{([^}]+)\}/)?.[1] ?? ''
  const referenceRoot = reference.match(/:root\s*\{([^}]+)\}/)?.[1] ?? ''
  const declarations = new Map([...root.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(match => [match[1], match[2]]))
  const referenceTokens = new Map([...referenceRoot.matchAll(/(--(?:drawer-w|slide-thumb-w|video-max-h|drop-line|chapter-gap|ease-drawer|dur-reorder|dur-controls-idle|video-well)):\s*([^;]+);/g)].map(match => [match[1], match[2]]))

  expect(referenceTokens.size).toBe(9)
  for (const [token, value] of referenceTokens) expect(declarations.get(token), token).toBe(value)

  const theme = [...source.matchAll(/@theme[^{}]*\{([^}]+)\}/g)].map(match => match[1]).join('\n')
  for (const mapping of [
    '--container-drawer: var(--drawer-w);',
    '--container-slide-thumb: var(--slide-thumb-w);',
    '--max-height-video: var(--video-max-h);',
    '--spacing-drop-line: var(--drop-line);',
    '--spacing-chapter-gap: var(--chapter-gap);',
    '--color-video-well: var(--video-well);',
    '--ease-drawer: var(--ease-drawer);',
  ]) expect(theme).toContain(mapping)
  const compiler = await compile(source, { base: dirname(path), onDependency: () => {} })
  const css = compiler.build(['max-w-drawer', 'w-slide-thumb', 'max-h-video', 'h-drop-line', 'gap-chapter-gap', 'bg-video-well', 'ease-drawer', 'duration-reorder', 'duration-controls-idle'])
  for (const declaration of [
    'max-width: var(--drawer-w);',
    'width: var(--slide-thumb-w);',
    'max-height: var(--video-max-h);',
    'height: var(--drop-line);',
    'gap: var(--chapter-gap);',
    'background-color: var(--video-well);',
    'transition-timing-function: var(--ease-drawer);',
    'transition-duration: var(--dur-reorder);',
    'transition-duration: var(--dur-controls-idle);',
  ]) expect(css, declaration).toContain(declaration)
})

test('the renderer defines every shared floating-list token with its reference value', async () => {
  const source = await readFile(new URL('../renderer/src/global.css', import.meta.url), 'utf8')
  const reference = await readFile(new URL('../../../design-system/reference/tokens.css.md', import.meta.url), 'utf8')
  const root = source.match(/:root,\s*\[data-theme='dark'\]\s*\{([^}]+)\}/)?.[1] ?? ''
  const referenceRoot = reference.match(/:root\s*\{([^}]+)\}/)?.[1] ?? ''
  const declarations = new Map([...root.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(match => [match[1], match[2]]))
  const tokens = [...referenceRoot.matchAll(/(--menu-[\w-]+|--type-menu-[\w-]+|--conversation-min|--zoom-field-w):\s*([^;]+);/g)]
  expect(tokens).toHaveLength(18)
  for (const [, token, value] of tokens) expect(declarations.get(token), token).toBe(value)
  for (const token of ['--menu-surface', '--menu-line', '--menu-highlight']) expect(declarations.has(token), token).toBe(true)
})

test('the renderer defines every shared field and dialog token with its reference value', async () => {
  const source = await readFile(new URL('../renderer/src/global.css', import.meta.url), 'utf8')
  const reference = await readFile(new URL('../../../design-system/reference/tokens.css.md', import.meta.url), 'utf8')
  const root = source.match(/:root,\s*\[data-theme='dark'\]\s*\{([^}]+)\}/)?.[1] ?? ''
  const referenceRoot = reference.match(/:root\s*\{([^}]+)\}/)?.[1] ?? ''
  const declarations = new Map([...root.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(match => [match[1], match[2]]))
  const tokens = [...referenceRoot.matchAll(/(--(?:field-[\w-]+|type-field-[\w-]+|dialog-w-(?:sm|md|lg)|dialog-(?:inset|gap|radius)|type-dialog-title-[\w-]+|float-edge)):\s*([^;]+);/g)]
  expect(tokens).toHaveLength(23)
  for (const [, token, value] of tokens) expect(declarations.get(token), token).toBe(value)
  expect(source).toMatch(/@media\s*\(pointer:\s*coarse\)[\s\S]*?--field-h:\s*var\(--touch-target\)/)
})

test('floating lists layer above dialogs and toasts layer above both', async () => {
  const source = await readFile(new URL('../renderer/src/global.css', import.meta.url), 'utf8')
  const layer = (name: string) => Number(source.match(new RegExp(`--z-${name}:\\s*(\\d+);`))?.[1])

  expect(layer('menu')).toBeGreaterThan(layer('dialog'))
  expect(layer('toast')).toBeGreaterThan(layer('dialog'))
  expect(layer('toast')).toBeGreaterThan(layer('menu'))
})

test('Tailwind exposes only token-backed defaults, containers and matching breakpoints', async () => {
  const path = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const source = await readFile(path, 'utf8')
  const theme = [...source.matchAll(/@theme[^{}]*\{([^}]+)\}/g)].map(match => match[1]).join('\n')
  for (const namespace of ['shadow', 'radius', 'ease', 'font-weight', 'leading', 'tracking', 'breakpoint']) {
    expect(theme.includes(`--${namespace}-*: initial;`), namespace).toBe(true)
  }
  for (const [name, token] of [['menu', 'menu-w'], ['host', 'host-container'], ['source-viewer-wide', 'source-viewer-wide']]) {
    expect(theme.includes(`--container-${name}: var(--${token});`), name).toBe(true)
  }
  expect(theme).toContain('--default-transition-timing-function: var(--ease-out);')
  expect(theme).toContain('--default-transition-duration: var(--dur-press);')
  expect(theme).toContain('--font-weight-normal: var(--weight-regular);')
  expect(theme).toContain('--font-weight-medium: var(--weight-medium);')
  expect(theme).toContain('--font-weight-semibold: var(--weight-semibold);')
  const breakpoints = [...theme.matchAll(/--breakpoint-([\w-]+):\s*([^;]+);/g)]
  expect(breakpoints.map(match => match[1]).sort()).toEqual(['compact', 'composer-narrow', 'medium', 'panel-expanded', 'panel-stack'])
  const compiler = await compile(source, { base: dirname(path), onDependency: () => {} })
  const defaults = ['shadow', 'shadow-md', 'rounded', 'font-bold', 'leading-relaxed', 'tracking-wide', 'ease-in-out', 'sm:flex', 'md:flex', 'xl:flex']
  for (const name of ['host-container', 'source-viewer-wide']) {
    const values = [...source.matchAll(new RegExp(`--${name}:\\s*([^;]+);`, 'g'))].map(match => match[1])
    expect(values).toHaveLength(2)
    expect(values[1], name).toBe(values[0])
  }
  const css = compiler.build([...defaults, 'shadow-pop', 'rounded-md', 'font-medium', 'ease-out', 'transition-colors', 'host-narrow:hidden', 'source-viewer-wide:flex-row', ...breakpoints.map(match => `${match[1]}:flex`)])
  for (const utility of defaults) expect(css.includes(`.${utility.replaceAll(':', '\\:')} {`), utility).toBe(false)
  expect(css).toContain('var(--shadow-pop)')
  expect(css).toContain('border-radius: var(--radius-md);')
  expect(css).toContain('font-weight: var(--weight-medium);')
  expect(css).toContain('transition-timing-function: var(--ease-out);')
  expect(css).toContain('@container (width < 30rem)')
  expect(css).toContain('@container source-viewer (width >= 40rem)')
  expect(css).not.toMatch(/@container[^{}]*var\(/)
  for (const [, name, value] of breakpoints) {
    const token = source.match(new RegExp(`--bp-${name}:\\s*([^;]+);`))?.[1]
    expect(value, name).toBe(token)
    expect(css).toContain(`@media (width >= ${value})`)
  }
})

test('renderer controls and motion use token utilities instead of default style classes', async () => {
  const root = fileURLToPath(new URL('../renderer/src', import.meta.url))
  const violations: string[] = []
  const forbidden = /(?<![\w-])(?:(?:shadow|rounded)(?![\w-])|rounded-full\b|(?:outline|ring)(?:-offset)?-\d+(?![\w-])|(?:leading|tracking)-[\w-]+|duration-\d+|stroke-\d+|font-bold\b|animate-pulse\b|(?:sm|md|lg|xl|2xl):(?=[\w@]))/g
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.tsx')) continue
    const path = join(entry.parentPath, entry.name)
    const source = await readFile(path, 'utf8')
    for (const match of source.matchAll(forbidden)) {
      violations.push(`${relative(root, path)}:${source.slice(0, match.index).split('\n').length}: ${match[0]}`)
    }
  }
  expect(violations).toEqual([])
  const path = join(root, 'global.css')
  const compiler = await compile(await readFile(path, 'utf8'), { base: root, onDependency: () => {} })
  const css = compiler.build(['focus-visible:focus-ring', 'focus-within:focus-ring', 'group-focus-visible:focus-ring', 'focus-inset', 'skeleton-pulse', 'duration-progress'])
  expect(css).toContain('outline: var(--ring-width) solid var(--accent);')
  expect(css).toContain('outline-offset: var(--focus-ring-offset, var(--ring-offset));')
  expect(css).toContain('--focus-ring-offset: calc(var(--ring-offset) * -1);')
  for (const utility of ['focus-visible', 'focus-within', 'group-focus-visible']) expect(css).toContain(`.${utility}\\:focus-ring`)
  expect(css).toContain('animation: skeleton-pulse var(--dur-pulse) var(--ease-standard) infinite;')
  expect(css).toContain('transition-duration: var(--dur-progress);')
})

test('hairlines, spacing and icon geometry remain backed by design tokens', async () => {
  const path = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const compiler = await compile(await readFile(path, 'utf8'), { base: dirname(path), onDependency: () => {} })
  const css = compiler.build(['border', 'border-t', 'border-r', 'border-b', 'border-l', 'border-2', 'border-l-2', 'h-px', 'decoration-passage', 'underline-offset-passage', 'stroke-strong', 'size-icon', 'p-4'])
  for (const [utility, property, value] of [
    ['border', 'border-width', 'var(--hairline)'],
    ['border-t', 'border-top-width', 'var(--hairline)'],
    ['border-r', 'border-right-width', 'var(--hairline)'],
    ['border-b', 'border-bottom-width', 'var(--hairline)'],
    ['border-l', 'border-left-width', 'var(--hairline)'],
    ['border-2', 'border-width', 'calc(var(--hairline) * 2)'],
    ['border-l-2', 'border-left-width', 'calc(var(--hairline) * 2)'],
    ['h-px', 'height', 'var(--hairline)'],
    ['decoration-passage', 'text-decoration-thickness', 'calc(var(--hairline) * 2)'],
    ['underline-offset-passage', 'text-underline-offset', 'calc(var(--hairline) * 2)'],
    ['stroke-strong', 'stroke-width', 'var(--icon-stroke-strong)'],
    ['size-icon', 'width', 'var(--icon-size)'],
    ['size-icon', 'height', 'var(--icon-size)'],
    ['p-4', 'padding', 'calc(var(--space-1) * 4)'],
  ]) {
    const rules = [...css.matchAll(new RegExp(`\\.${utility} \\{([^}]+)\\}`, 'g'))].map(match => match[1]).join('\n')
    const values = [...rules.matchAll(new RegExp(`(?<![\\w-])${property}: ([^;]+);`, 'g'))].map(match => match[1])
    expect(values.at(-1), `${utility}: ${property}`).toBe(value)
  }
})

test('compact IconButton dimensions compile from the existing control-xs token', async () => {
  const path = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const source = await readFile(path, 'utf8')
  expect(source).toContain('--control-xs: 28px;')
  const compiler = await compile(source, { base: dirname(path), onDependency: () => {} })
  const css = compiler.build(['size-control-xs', 'min-h-0', 'p-0'])
  expect(css).toMatch(/\.size-control-xs\s*\{\s*width: var\(--control-xs\);\s*height: var\(--control-xs\);/)
  expect(css).toMatch(/\.min-h-0\s*\{\s*min-height: 0px;/)
  expect(css).toMatch(/\.p-0\s*\{\s*padding: 0px;/)
})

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
    ['body-lg', '1.0625rem', '1.65', '400', '0'],
    ['body', '0.9375rem', '1.5', '400', '0'],
    ['label', '0.875rem', '1.35', '500', '0'],
    ['meta', '0.8125rem', '1.45', '400', '0'],
    ['caption', '0.75rem', '1.35', '500', '0.005em'],
    ['overline', '0.75rem', '1.3', '600', '0.06em'],
    ['badge', '0.6875rem', '1', '600', '0.02em'],
  ]
  const compiler = await compile(source, { base: dirname(path), onDependency: () => {} })
  const css = compiler.build(roles.map(([role]) => `text-${role}`))

  for (const [role, size, leading, weight, tracking] of roles) {
    for (const [suffix, value] of [['size', size], ['leading', leading], ['weight', weight], ['tracking', tracking]]) {
      expect(source).toContain(`--type-${role}-${suffix}: ${value};`)
    }
    expect(theme).toContain(`--text-${role}: var(--type-${role}-size);`)
    expect(theme).toContain(`--text-${role}--line-height: var(--type-${role}-leading);`)
    expect(theme).toContain(`--text-${role}--font-weight: var(--type-${role}-weight);`)
    expect(theme).toContain(`--text-${role}--letter-spacing: var(--type-${role}-tracking);`)
    const rule = css.match(new RegExp(`\\.text-${role} \\{([^}]+)\\}`))?.[1]
    expect(rule, role).toContain(`font-size: var(--type-${role}-size);`)
    expect(rule, role).toContain(`line-height: var(--tw-leading, var(--type-${role}-leading));`)
    expect(rule, role).toContain(`font-weight: var(--tw-font-weight, var(--type-${role}-weight));`)
    expect(rule, role).toContain(`letter-spacing: var(--tw-tracking, var(--type-${role}-tracking));`)
    const legacyRole = source.match(new RegExp(`\\.cx-text-${role} \\{([^}]+)\\}`))?.[1]
    expect(legacyRole, role).toContain(`font-size: var(--type-${role}-size);`)
    expect(legacyRole, role).toContain(`line-height: var(--type-${role}-leading);`)
    expect(legacyRole, role).toContain(`font-weight: var(--type-${role}-weight);`)
    expect(legacyRole, role).toContain(`letter-spacing: var(--type-${role}-tracking);`)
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

test('Tooltip width and the video picture width come from tokens, and Tooltips animate only on delayed-open', async () => {
  const path = fileURLToPath(new URL('../renderer/src/global.css', import.meta.url))
  const source = await readFile(path, 'utf8')
  const reference = await readFile(fileURLToPath(new URL('../../../design-system/reference/tokens.css.md', import.meta.url)), 'utf8')
  for (const token of ['--tooltip-max-w: 20rem;', '--video-max-w: calc(var(--video-max-h) * 16 / 9);']) {
    expect(source, token).toContain(token)
    expect(reference, token).toContain(token)
  }
  const theme = [...source.matchAll(/@theme[^{}]*\{([^}]+)\}/g)].map(match => match[1]).join('\n')
  for (const mapping of ['--container-tooltip: var(--tooltip-max-w);', '--container-video: var(--video-max-w);', '--spacing-control-md: var(--control-md);', '--spacing-touch-target: var(--touch-target);']) expect(theme).toContain(mapping)
  const compiler = await compile(source, { base: dirname(path), onDependency: () => {} })
  const css = compiler.build(['max-w-tooltip', 'max-w-video', 'size-control-md', 'size-touch-target', 'min-h-control-md'])
  expect(css).toMatch(/\.max-w-tooltip\s*\{\s*max-width: var\(--tooltip-max-w\);/)
  expect(css).toMatch(/\.size-control-md\s*\{\s*width: var\(--control-md\);\s*height: var\(--control-md\);/)
  expect(source).not.toContain("data-state='instant-open'")
  expect(source).toMatch(/\.tooltip-motion\[data-state='delayed-open'\]\s*\{\s*animation: tooltip-in/)
})
