import type { DeckBullet, DeckSlide } from '../../../shared/deck'
import type { Aspect } from './timeline'
import { fitCodeListing } from './code'

export type SplitOptions = { aspect?: Aspect; bulletLimit?: 5 | 8 }

export function isDeckSlideTitleDrawn(slide: Pick<DeckSlide, 'layout'>): boolean {
  return slide.layout !== 'Statement' && slide.layout !== 'Question'
}

/** Pure pagination. The adapter measures each candidate in its final browser window. */
export function splitOverflow<T extends DeckSlide>(slide: T, measure: (candidate: T) => number, maxHeight: number, options: SplitOptions = {}): T[] {
  const limit = options.aspect === 'portrait' ? 3 : options.bulletLimit ?? 5
  if (!Number.isFinite(maxHeight) || maxHeight <= 0) throw new Error('Available slide height must be positive')
  if (slide.layout === 'Code') {
    if (fitCodeListing(slide.code, options.aspect ?? 'landscape', 1, 1).overflow || measure(slide) > maxHeight) throw new Error(`Code listing overflows: ${slide.title}`)
    return [slide]
  }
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
  const repeatedField = slide.layout === 'Picture grid' || slide.layout === 'Cards' || slide.layout === 'Steps' || slide.layout === 'Timeline'
    ? slide.layout === 'Picture grid' ? 'pictures' : slide.layout === 'Cards' ? 'cards' : slide.layout === 'Steps' ? 'steps' : 'points'
    : undefined
  if (repeatedField) {
    const values = (slide as T & Record<string, unknown>)[repeatedField] as unknown[]
    const landscapeLimit = slide.layout === 'Picture grid' ? 4 : slide.layout === 'Steps' ? 5 : 6
    const itemLimit = options.aspect === 'portrait' ? 3 : landscapeLimit
    const pages: T[] = []
    let current: unknown[] = []
    const candidate = (items: unknown[]) => ({ ...slide, [repeatedField]: items,
      ...(slide.layout === 'Picture grid' ? { pictureGridLabels: slide.pictureGridLabels ?? slide.pictures.map(item => item.label) } : {}),
    } as T)
    if (measure(candidate([])) > maxHeight) throw new Error(`Slide title cannot fit: ${slide.title}`)
    for (const item of values) {
      const next = [...current, item]
      if (next.length > itemLimit || measure(candidate(next)) > maxHeight) {
        if (!current.length) throw new Error('Slide item cannot fit')
        pages.push(candidate(current))
        current = [item]
        if (measure(candidate(current)) > maxHeight) throw new Error('Slide item cannot fit')
      } else current = next
    }
    if (current.length) pages.push(candidate(current))
    return pages
  }
  if (slide.layout === 'Full picture' || slide.layout === 'Picture with caption' || slide.layout === 'Two pictures'
    || slide.layout === 'Comparison' || slide.layout === 'Pros and cons' || slide.layout === 'Cause and effect') return [slide]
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
