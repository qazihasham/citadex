import { fixtureDeck } from './fixture'
import { renderDeckPage, prepareScene, paginateDeck } from './renderer'
import { artifactThemes } from './themes'
import type { Deck } from '../../../shared/deck'
import type { Aspect } from './timeline'
import { readSceneManifest } from './manifest'
import { canvasSize } from './layout'
import { scenePixelsPerInch, type ScenePageManifest } from '../../../shared/scene-export'

const safeAreaParts = [
  'h2', '.scene-title-rule', '.scene-kicker', '.scene-bullet', '.scene-media', '.scene-credit',
  '.scene-agenda-item', '.scene-divider-number', '.scene-column', '.scene-column h3', '.scene-column p',
  '.scene-statement', '.scene-quote-mark', '.scene-quote', '.scene-quote-credit',
  '.scene-definition-term', '.scene-definition', '.scene-question-mark', '.scene-question',
  '.scene-number', '.scene-number-row-value', '.scene-number-item', '.scene-label', '.scene-context',
  '.scene-closing-takeaway', '.scene-hero-subtitle',
  '.scene-picture-caption', '.scene-picture-item', '.scene-picture-item img', '.scene-picture-item figcaption', '.scene-picture-credit',
  '.scene-relation-card', '.scene-relation-card h3', '.scene-relation-card p', '.scene-step', '.scene-step-number',
  '.scene-timeline-point', '.scene-timeline-date', '.scene-timeline-dot', '.scene-connector', '.scene-full-picture-band',
  '.scene-code-card', '.scene-code-lines', '.scene-code-number', '.scene-code-text', '.scene-code-text span', '.scene-code-credit',
].join(', ')

export function assertSceneSafeArea(page: HTMLElement, theme: string, aspect: Aspect, pageNumber: number): void {
  const styles = getComputedStyle(page)
  const safeX = parseFloat(styles.getPropertyValue('--at-safe-x'))
  const safeY = parseFloat(styles.getPropertyValue('--at-safe-y'))
  for (const element of page.querySelectorAll<HTMLElement>(safeAreaParts)) {
    if (page.dataset.layout === 'Full picture' && element.matches('.scene-media.scene-illustration')) continue
    const box = element.getBoundingClientRect()
    if (!box.width && !box.height) continue
    if (box.x < safeX - 1 || box.y < safeY - 1 || box.right > page.clientWidth - safeX + 1 || box.bottom > page.clientHeight - safeY + 1) {
      throw new Error(`Scene overflows its safe area: ${theme}/${aspect}/${pageNumber}: ${element.className}`)
    }
  }
}

let deck: Deck
let aspect: Aspect
let currentPage = -1
const host = document.createElement('main')
document.body.style.margin = '0'
document.body.style.overflow = 'hidden'
document.body.append(host)

declare global {
  interface Window {
    sceneStills: {
      prepare: (theme: string, format: Aspect) => Promise<number>
      prepareDeck: (saved: Deck, format: Aspect, figureFiles?: Record<string, string>) => Promise<number>
      show: (index: number) => Promise<{ overflow: string[] }>
      manifest: () => ScenePageManifest
      print: () => Promise<number>
    }
  }
}

window.sceneStills = {
  async prepareDeck(saved, format, figureFiles = {}) {
    aspect = format
    const resolved = structuredClone(saved)
    for (const slide of resolved.slides) {
      for (const picture of [slide.picture, ...('pictures' in slide ? slide.pictures.map(item => item.picture) : [])]) {
        if (picture && figureFiles[picture.src]) picture.src = figureFiles[picture.src]
      }
    }
    deck = await paginateDeck(resolved, aspect, host)
    return deck.slides.length
  },
  async prepare(theme, format) {
    if (!artifactThemes.some(id => id === theme)) throw new Error(`Unknown Artifact theme: ${theme}`)
    aspect = format
    const initial = fixtureDeck('', '')
    initial.theme.id = theme
    const probe = renderDeckPage(initial, 0, { aspect })
    host.replaceChildren(probe)
    const styles = getComputedStyle(probe)
    const fixture = fixtureDeck(styles.getPropertyValue('--at-paper-shade').trim(), styles.getPropertyValue('--at-accent').trim())
    fixture.theme.id = theme
    deck = await paginateDeck(fixture, aspect, host)
    return deck.slides.length
  },
  async show(index) {
    currentPage = index
    const overflow = [...deck.slides[index]?.overflow ?? []]
    try {
      const page = renderDeckPage(deck, index, { aspect })
      host.replaceChildren(page)
      await prepareScene(page)
      if (page.dataset.titleOverflow === 'true') overflow.push(`Title cannot fit two lines at the minimum token size: ${deck.slides[index].title}`)
      assertSceneSafeArea(page, deck.theme.id ?? 'custom', aspect, index + 1)
    } catch (cause) {
      overflow.push(cause instanceof Error ? cause.message : String(cause))
    }
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    return { overflow: [...new Set(overflow)] }
  },
  manifest() {
    const page = host.querySelector<HTMLElement>('.scene')
    if (!page || !deck.slides[currentPage]) throw new Error('Show a Scene page before reading its manifest')
    return readSceneManifest(page, deck.slides[currentPage])
  },
  async print() {
    const size = canvasSize(aspect)
    const width = `${size.width / scenePixelsPerInch}in`
    const height = `${size.height / scenePixelsPerInch}in`
    const style = document.getElementById('scene-print-style') ?? document.createElement('style')
    style.id = 'scene-print-style'
    // Unit conversions, not new design values: the Scene stays at its native canvas size.
    style.textContent = `@page { size: ${width} ${height}; margin: 0; }
      html, body { margin: 0; padding: 0; }
      .scene-print-page { position: relative; overflow: hidden; break-after: page; break-inside: avoid; }
      .scene-print-page:last-child { break-after: auto; }
      .scene-print-page > .scene { position: absolute; top: 0; left: 0; transform: none; print-color-adjust: exact; }`
    document.head.append(style)
    document.body.style.overflow = 'visible'
    host.replaceChildren()
    for (let index = 0; index < deck.slides.length; index++) {
      const wrapper = document.createElement('div')
      wrapper.className = 'scene-print-page'
      Object.assign(wrapper.style, { width, height })
      const page = renderDeckPage(deck, index, { aspect })
      wrapper.append(page)
      host.append(wrapper)
      // Layouts can use fonts beyond the title/body defaults (for example Closing).
      await Promise.all(Array.from(page.querySelectorAll<HTMLElement>('*')).filter(element =>
        [...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()),
      ).map(element => {
        const font = getComputedStyle(element)
        return document.fonts.load(`${font.fontWeight} ${font.fontSize} ${font.fontFamily}`, element.textContent ?? '')
      }))
      await prepareScene(page)
    }
    await document.fonts.ready
    // Measure at native canvas resolution first. Zoom then scales layout as well as paint,
    // so Chromium paginates the whole Scene instead of clipping transformed grid content.
    style.textContent += `\n.scene-print-page > .scene { zoom: ${96 / scenePixelsPerInch}; }`
    return deck.slides.length
  },
}
