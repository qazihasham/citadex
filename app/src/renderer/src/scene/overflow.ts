import type { DeckBullet, DeckSlide } from '../../../shared/deck'
import type { Aspect } from './timeline'

export type SplitOptions = { aspect?: Aspect; bulletLimit?: 5 | 8 }

export function isDeckSlideTitleDrawn(slide: Pick<DeckSlide, 'layout'>): boolean {
  return slide.layout !== 'Statement' && slide.layout !== 'Question'
}

/** Pure pagination. The adapter measures each candidate in its final browser window. */
export function splitOverflow<T extends DeckSlide>(slide: T, measure: (candidate: T) => number, maxHeight: number, options: SplitOptions = {}): T[] {
  const limit = options.aspect === 'portrait' ? 3 : options.bulletLimit ?? 5
  if (!Number.isFinite(maxHeight) || maxHeight <= 0) throw new Error('Available slide height must be positive')
  if (slide.layout === 'Agenda' || slide.layout === 'Number row') {
    const agenda = slide.layout === 'Agenda'
    const items = agenda ? slide.sections : slide.numbers
    const itemLimit = options.aspect === 'portrait' ? 3 : agenda ? 6 : 4
    const candidate = (selected: typeof items) => agenda
      ? { ...slide, sections: selected } as T
      : { ...slide, numbers: selected } as T
    if (measure(candidate([] as unknown as typeof items)) > maxHeight) throw new Error(`Slide title cannot fit: ${slide.title}`)
    const pages: T[] = []
    let current: typeof items = [] as unknown as typeof items
    for (const item of items) {
      const next = [...current, item] as typeof items
      if (next.length > itemLimit || measure(candidate(next)) > maxHeight) {
        if (!current.length) throw new Error('Slide item cannot fit')
        pages.push(candidate(current))
        current = [item] as unknown as typeof items
        if (measure(candidate(current)) > maxHeight) throw new Error('Slide item cannot fit')
      } else current = next
    }
    if (current.length) pages.push(candidate(current))
    return pages
  }
  const fits = (bullets: DeckBullet[]) => bullets.length <= limit && measure({ ...slide, bullets }) <= maxHeight
  if (!fits([])) throw new Error(`Slide title cannot fit: ${slide.title}`)
  if (fits(slide.bullets)) return [slide]
  const result: T[] = []
  let bullets: DeckBullet[] = []
  function append(bullet: DeckBullet) {
    if (!fits([bullet])) throw new Error(`Slide span cannot fit: ${bullet.spanId ?? bullet.id}`)
    if (bullets.length && !fits([...bullets, bullet])) {
      result.push({ ...slide, bullets })
      bullets = []
    }
    bullets.push(bullet)
  }
  for (const bullet of slide.bullets) {
    if (fits([bullet])) { append(bullet); continue }
    if (!bullet.subBullets.length) {
      let text = ''
      for (const word of bullet.text.split(/\s+/)) {
        const candidate = text ? `${text} ${word}` : word
        if (text && !fits([{ ...bullet, text: candidate }])) {
          append({ ...bullet, text })
          text = word
        } else text = candidate
      }
      append({ ...bullet, text })
      continue
    }
    let part: DeckBullet = { ...bullet, subBullets: [] }
    for (const subBullet of bullet.subBullets) {
      const candidate = { ...part, subBullets: [...part.subBullets, subBullet] }
      if (part.subBullets.length && !fits([candidate])) {
        append(part)
        part = { ...bullet, subBullets: [subBullet] }
      } else part = candidate
    }
    append(part)
  }
  if (bullets.length) result.push({ ...slide, bullets })
  return result
}
