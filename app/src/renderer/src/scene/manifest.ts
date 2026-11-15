import type { DeckSlide, SlideLayout } from '../../../shared/deck'
import type { SceneBox, SceneElement, ScenePageManifest, SceneTextRun } from '../../../shared/scene-export'

/** Convert browser-resolved sRGB colours to DrawingML's six-digit RGB form. */
function colour(value: string): string | undefined {
  if (!value || value === 'transparent') return undefined
  const hex = /^#([\da-f]{6})$/i.exec(value)
  if (hex) return hex[1].toUpperCase()
  const rgb = /^rgba?\(([^)]+)\)$/.exec(value)
  if (!rgb) throw new Error(`Scene colour is not resolved to sRGB: ${value}`)
  const parts = rgb[1].split(/[,\s/]+/).map(Number)
  if (parts[3] === 0) return undefined
  return parts.slice(0, 3).map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('').toUpperCase()
}

function transparency(value: string): number {
  const rgba = /^rgba\(([^)]+)\)$/.exec(value)
  return rgba ? Math.round((1 - Number(rgba[1].split(/[,\s/]+/)[3])) * 100) : 0
}

/** Read only after prepareScene. No export layout or theme values are invented here. */
export function readSceneManifest(page: HTMLElement, slide: DeckSlide): ScenePageManifest {
  const documentRef = page.ownerDocument
  const view = documentRef.defaultView!
  const origin = page.getBoundingClientRect()
  const elements: SceneElement[] = []
  const textBlocks = new Map<HTMLElement, Extract<SceneElement, { type: 'text' }>>()
  const box = (rect: DOMRect): SceneBox => ({ x: rect.x - origin.x, y: rect.y - origin.y, width: rect.width, height: rect.height })
  const textStyle = (element: HTMLElement): Omit<SceneTextRun, 'text'> => {
    const style = view.getComputedStyle(element)
    return { fontFamily: style.fontFamily.split(',')[0].trim().replace(/^['"]|['"]$/g, ''),
      fontSize: parseFloat(style.fontSize), fontWeight: Number(style.fontWeight) || (style.fontWeight === 'bold' ? 700 : 400),
      color: colour(style.color)!, italic: style.fontStyle === 'italic' }
  }
  const readPseudo = (element: HTMLElement, pseudo: '::before' | '::after') => {
    const style = view.getComputedStyle(element, pseudo)
    if (!style.content || style.content === 'none' || style.content === 'normal') return
    const probe = documentRef.createElement('span')
    // Materialise only the decoration to ask the browser for its geometry. Remove it before walking text.
    for (const name of ['position', 'display', 'box-sizing', 'width', 'height', 'top', 'right', 'bottom', 'left',
      'margin', 'padding', 'border-top', 'border-right', 'border-bottom', 'border-left', 'grid-row', 'grid-column', 'align-self', 'transform', 'transform-origin']) {
      probe.style.setProperty(name, style.getPropertyValue(name))
    }
    probe.style.visibility = 'hidden'
    element.append(probe)
    const bounds = box(probe.getBoundingClientRect())
    probe.remove()
    const fill = colour(style.backgroundColor)
    if (fill && bounds.width && bounds.height) elements.push({ type: 'shape', box: bounds, fill, fillTransparency: transparency(style.backgroundColor), lineWidth: 0, radius: parseFloat(style.borderTopLeftRadius) || 0 })
    const angleOf = (transform: string) => {
      const matrix = /^matrix\(([^)]+)\)$/.exec(transform)
      if (!matrix) return 0
      const [a, b] = matrix[1].split(',').map(Number)
      return Math.atan2(b, a)
    }
    let rotation = angleOf(style.transform)
    for (let parent: HTMLElement | null = element; parent; parent = parent.parentElement) rotation += angleOf(view.getComputedStyle(parent).transform)
    const extra = (edges: string[]) => style.boxSizing === 'border-box' ? 0 : edges.reduce((sum, edge) =>
      sum + (parseFloat(style.getPropertyValue(`padding-${edge}`)) || 0) + (parseFloat(style.getPropertyValue(`border-${edge}-width`)) || 0), 0)
    const rawWidth = (parseFloat(style.width) || bounds.width) + extra(['left', 'right'])
    const rawHeight = (parseFloat(style.height) || bounds.height) + extra(['top', 'bottom'])
    const point = (x: number, y: number) => ({
      x: bounds.x + bounds.width / 2 + (x - rawWidth / 2) * Math.cos(rotation) - (y - rawHeight / 2) * Math.sin(rotation),
      y: bounds.y + bounds.height / 2 + (x - rawWidth / 2) * Math.sin(rotation) + (y - rawHeight / 2) * Math.cos(rotation),
    })
    for (const edge of ['top', 'right', 'bottom', 'left'] as const) {
      const width = parseFloat(style.getPropertyValue(`border-${edge}-width`))
      const line = width ? colour(style.getPropertyValue(`border-${edge}-color`)) : undefined
      if (!line) continue
      const vertical = edge === 'right' || edge === 'left'
      const fixedX = edge === 'right' ? rawWidth - width / 2 : width / 2
      const fixedY = edge === 'bottom' ? rawHeight - width / 2 : width / 2
      const start = point(vertical ? fixedX : 0, vertical ? 0 : fixedY)
      const end = point(vertical ? fixedX : rawWidth, vertical ? rawHeight : fixedY)
      const length = vertical ? rawHeight : rawWidth
      elements.push({ type: 'shape', kind: 'line', box: {
        x: (start.x + end.x - length) / 2, y: (start.y + end.y) / 2, width: length, height: 0,
      }, line, lineWidth: width, radius: 0, rotate: rotation * 180 / Math.PI + (vertical ? 90 : 0) })
    }
  }
  const readText = (text: Text) => {
    if (!text.data || !text.parentElement || text.data === '\u2060') return
    const run = textStyle(text.parentElement)
    let block = text.parentElement
    while (block.parentElement && block !== page) {
      const display = view.getComputedStyle(block).display
      if (display && display !== 'contents' && !display.startsWith('inline')) break
      block = block.parentElement
    }
    const range = documentRef.createRange()
    range.selectNodeContents(text)
    const rect = range.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const existing = textBlocks.get(block)
    if (existing) {
      const top = Math.min(existing.box.y, rect.y - origin.y)
      existing.box.height = Math.max(existing.box.y + existing.box.height, rect.bottom - origin.y) - top
      existing.box.y = top
      existing.runs.push({ ...run, text: text.data })
    } else {
      const bounds = block.getBoundingClientRect()
      const style = view.getComputedStyle(block)
      const inset = (side: 'Left' | 'Right') => (parseFloat(style[`padding${side}`]) || 0) + (parseFloat(style[`border${side}Width`]) || 0)
      textBlocks.set(block, { type: 'text', box: {
        x: bounds.x - origin.x + inset('Left'), y: rect.y - origin.y,
        width: bounds.width - inset('Left') - inset('Right'), height: rect.height,
      }, runs: [{ ...run, text: text.data }], lineSpacing: parseFloat(style.lineHeight) || undefined,
      align: style.textAlign === 'center' || style.textAlign === 'right' || style.textAlign === 'justify' ? style.textAlign : 'left' })
    }
  }
  const visit = (element: HTMLElement) => {
    const style = view.getComputedStyle(element)
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return
    if (element.matches('.scene-code-text')) return
    const bounds = element.getBoundingClientRect()
    if (element !== page && bounds.width && bounds.height) {
      const fill = colour(style.backgroundColor)
      const lineWidth = parseFloat(style.borderTopWidth) || 0
      const line = lineWidth ? colour(style.borderTopColor) : undefined
      if (fill || line) elements.push({ type: 'shape', box: box(bounds), fill, fillTransparency: transparency(style.backgroundColor), line, lineWidth, radius: parseFloat(style.borderTopLeftRadius) || 0 })
    }
    if (element.tagName === 'IMG') {
      const image = element as HTMLImageElement
      const frame = image.closest('figure')
      const credit = frame?.querySelector('.scene-credit, .scene-picture-credit')?.textContent ?? ''
      elements.push({ type: 'picture', box: box(bounds), src: image.src, fit: style.objectFit === 'cover' ? 'cover' : 'contain',
        naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight, credit, alt: image.alt })
      return
    }
    readPseudo(element, '::before')
    if (element.matches('.scene-code-lines')) {
      const lines = [...element.querySelectorAll<HTMLElement>('.scene-code-text')]
      if (lines.length) {
        const first = lines[0].getBoundingClientRect()
        const last = lines.at(-1)!.getBoundingClientRect()
        const runs = lines.flatMap((line, index) => [
          ...Array.from(line.children, token => ({ ...textStyle(token as HTMLElement), text: token.textContent ?? '' })),
          ...(index < lines.length - 1 ? [{ ...textStyle(line), text: '\n' }] : []),
        ])
        elements.push({ type: 'text', box: { ...box(first), height: last.bottom - first.top }, runs,
          lineSpacing: parseFloat(view.getComputedStyle(lines[0]).lineHeight) || undefined })
      }
    }
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) readText(node as Text)
      else if (node instanceof view.HTMLElement) visit(node)
    }
    // Inline emphasis and citation markers belong to their enclosing text block.
    // Emit after its decorations so highlight backgrounds stay behind all runs.
    const text = textBlocks.get(element)
    if (text) elements.push(text)
    readPseudo(element, '::after')
  }
  // The full-bleed picture is behind the copy despite its later DOM position.
  if (page.dataset.layout === 'Full picture') {
    const media = page.querySelector<HTMLElement>('.scene-media')
    if (media) visit(media)
    for (const child of page.children) if (child !== media && child instanceof view.HTMLElement) visit(child)
  } else visit(page)
  const notes = [slide.notes, ...slide.citations.map(citation => [
    `[${citation.marker}] ${citation.label}`,
    citation.citation ? `“${citation.citation.quote}”` : '',
  ].filter(Boolean).join('\n'))].filter(Boolean).join('\n\n')
  const background = colour(view.getComputedStyle(page).backgroundColor)
  if (!background) throw new Error('The Scene has no resolved background colour')
  return { layout: page.dataset.layout as SlideLayout, width: parseFloat(page.style.width), height: parseFloat(page.style.height), background, notes, elements }
}
