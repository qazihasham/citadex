import { fixtureDeck } from './fixture'
import { renderDeckPage, prepareScene, paginateDeck } from './renderer'
import { artifactThemes } from './themes'
import type { Deck } from '../../../shared/deck'
import type { Aspect } from './timeline'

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
      show: (index: number) => Promise<void>
    }
  }
}

window.sceneStills = {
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
    const page = renderDeckPage(deck, index, { aspect })
    host.replaceChildren(page)
    await prepareScene(page)
    const styles = getComputedStyle(page)
    const safeX = parseFloat(styles.getPropertyValue('--at-safe-x'))
    const safeY = parseFloat(styles.getPropertyValue('--at-safe-y'))
    for (const element of page.querySelectorAll<HTMLElement>('h2, .scene-bullet, .scene-media')) {
      const box = element.getBoundingClientRect()
      if (box.x < safeX - 1 || box.y < safeY - 1 || box.right > page.clientWidth - safeX + 1 || box.bottom > page.clientHeight - safeY + 1) {
        throw new Error(`Scene overflows its safe area: ${deck.theme.id}/${aspect}/${index + 1}: ${element.className}`)
      }
      if (element.classList.contains('scene-media') && (!box.width || !box.height)) throw new Error('Picture has no visible area')
    }
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  },
}
