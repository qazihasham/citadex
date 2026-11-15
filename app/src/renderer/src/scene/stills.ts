import { fixtureDeck } from './fixture'
import { renderDeckPage, prepareScene, paginateDeck } from './renderer'
import { artifactThemes } from './themes'
import type { Deck } from '../../../shared/deck'
import type { Aspect } from './timeline'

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
    }
  }
}

window.sceneStills = {
  async prepareDeck(saved, format, figureFiles = {}) {
    aspect = format
    const resolved = structuredClone(saved)
    for (const slide of resolved.slides) {
      for (const picture of [slide.picture, ...('pictures' in slide ? slide.pictures.map(item => item.picture) : [])]) {
        if (picture?.kind === 'source-figure' && figureFiles[picture.src]) picture.src = figureFiles[picture.src]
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
}
