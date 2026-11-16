import type { DeckBullet, DeckSlide } from './deck'
type Aspect = 'landscape' | 'portrait'
import { fitCodeListing } from './code'
import { describesFigure } from './numbers'

export type SplitOptions = { aspect?: Aspect; bulletLimit?: 5 | 8 }

export function isDeckSlideTitleDrawn(slide: Pick<DeckSlide, 'layout'>): boolean {
  return slide.layout !== 'Statement' && slide.layout !== 'Question'
}

/** Retain checked wording and citations when display figures cannot fit at their token size. */
function numberFallback(slide: DeckSlide): DeckSlide | undefined {
  const base = { title: slide.title, kicker: slide.kicker, notes: slide.notes, citations: slide.citations, continuationOf: slide.continuationOf }
  if (slide.layout === 'Big number') {
    const field = describesFigure(slide.context) ? 'context' : describesFigure(slide.label) ? 'label' : undefined
    return field ? { ...base, layout: 'Statement', statement: slide[field], bullets: [], fieldCitationMarkers: { statement: slide.fieldCitationMarkers?.[field] ?? [] } } : undefined
  }
  if (slide.layout === 'Number row') return { ...base, layout: 'Bullets', bullets: slide.numbers.map((number, i) => ({
    id: `number-${i}`, text: `${number.value} ${number.label}`, subBullets: [],
    citationMarkers: [...new Set([...(slide.fieldCitationMarkers?.[`numbers.${i}.value`] ?? number.citationMarkers ?? []), ...(slide.fieldCitationMarkers?.[`numbers.${i}.label`] ?? [])])],
  })) }
  return undefined
}

/** Pure pagination. The adapter measures each candidate in its final browser window. */
export function splitOverflow<T extends DeckSlide>(slide: T, measure: (candidate: T) => number, maxHeight: number, options: SplitOptions = {}): T[] {
  const pictureColumns = slide.layout === 'Text and picture' || slide.layout === 'Picture and text'
  const limit = options.aspect === 'portrait' ? 3 : pictureColumns ? 4 : options.bulletLimit ?? 5
  if (!Number.isFinite(maxHeight) || maxHeight <= 0) throw new Error('Available slide height must be positive')
  if (slide.layout === 'Title') return [slide]
  if (pictureColumns && measure({ ...slide, bullets: [] }) > maxHeight) {
    return splitOverflow({ ...slide, layout: 'Bullets', picture: undefined } as T, measure, maxHeight, options)
  }
  const fallbackNumbers = () => {
    const fallback = numberFallback(slide)
    return fallback ? splitOverflow(fallback as T, measure, maxHeight, options) : []
  }
  if (slide.layout === 'Big number' && measure(slide) > maxHeight) return fallbackNumbers()
  const itemMarkers = (field: string, start: number, count: number) => slide.fieldCitationMarkers && Object.fromEntries(
    Object.entries(slide.fieldCitationMarkers).flatMap(([path, markers]) => {
      if (!path.startsWith(`${field}.`)) return [[path, markers]]
      const [index, ...rest] = path.slice(field.length + 1).split('.')
      return Number(index) >= start && Number(index) < start + count
        ? [[`${field}.${Number(index) - start}${rest.length ? `.${rest.join('.')}` : ''}`, markers]] : []
    }))
  if (slide.layout === 'Code') {
    if (fitCodeListing(slide.code, options.aspect ?? 'landscape', 1, 1).overflow || measure(slide) > maxHeight) throw new Error(`Code listing overflows: ${slide.title}`)
    return [slide]
  }
  if (slide.layout === 'Agenda' || slide.layout === 'Number row') {
    const agenda = slide.layout === 'Agenda'
    const items = agenda ? slide.sections : slide.numbers
    const itemLimit = options.aspect === 'portrait' ? 3 : agenda ? 6 : 4
    let offset = 0
    const candidate = (selected: typeof items, start = offset) => ({ ...slide, [agenda ? 'sections' : 'numbers']: selected,
      fieldCitationMarkers: itemMarkers(agenda ? 'sections' : 'numbers', start, selected.length) } as T)
    if (measure(candidate([] as unknown as typeof items)) > maxHeight) throw new Error(`Slide title cannot fit: ${slide.title}`)
    if (!agenda) {
      const plans = new Map<number, T[] | undefined>()
      const partition = (start: number): T[] | undefined => {
        if (start === items.length) return []
        if (plans.has(start)) return plans.get(start)
        for (let count = Math.min(itemLimit, items.length - start); count >= 2; count--) {
          if (items.length - start - count === 1) continue
          const page = candidate(items.slice(start, start + count), start)
          if (measure(page) > maxHeight) continue
          const remaining = partition(start + count)
          if (remaining) {
            const pages = [page, ...remaining]
            plans.set(start, pages)
            return pages
          }
        }
        plans.set(start, undefined)
        return undefined
      }
      return partition(0) ?? fallbackNumbers()
    }
    const pages: T[] = []
    let current: typeof items = [] as unknown as typeof items
    for (const item of items) {
      const next = [...current, item] as typeof items
      if (next.length > itemLimit || measure(candidate(next)) > maxHeight) {
        if (!current.length) {
          throw new Error('Slide item cannot fit')
        }
        pages.push(candidate(current))
        offset += current.length
        current = [item] as unknown as typeof items
        if (measure(candidate(current)) > maxHeight) {
          throw new Error('Slide item cannot fit')
        }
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
    let offset = 0
    const candidate = (items: unknown[]) => ({ ...slide, [repeatedField]: items,
      fieldCitationMarkers: itemMarkers(repeatedField, offset, items.length),
      ...(slide.layout === 'Picture grid' ? { pictureGridLabels: slide.pictureGridLabels ?? slide.pictures.map(item => item.label) } : {}),
    } as T)
    if (measure(candidate([])) > maxHeight) throw new Error(`Slide title cannot fit: ${slide.title}`)
    for (const item of values) {
      const next = [...current, item]
      if (next.length > itemLimit || measure(candidate(next)) > maxHeight) {
        if (!current.length) throw new Error('Slide item cannot fit')
        pages.push(candidate(current))
        offset += current.length
        current = [item]
        if (measure(candidate(current)) > maxHeight) throw new Error('Slide item cannot fit')
      } else current = next
    }
    if (current.length) pages.push(candidate(current))
    return pages
  }
  if (slide.layout === 'Full picture' || slide.layout === 'Picture with caption' || slide.layout === 'Two pictures'
    || slide.layout === 'Comparison' || slide.layout === 'Pros and cons' || slide.layout === 'Cause and effect') return [slide]
  const result: T[] = []
  const candidate = (bullets: DeckBullet[]): T => pictureColumns && result.length
    ? { ...slide, layout: 'Bullets', picture: undefined, bullets } as T : { ...slide, bullets }
  const fits = (bullets: DeckBullet[]) => bullets.length <= (pictureColumns && result.length && options.aspect !== 'portrait' ? options.bulletLimit ?? 5 : limit) && measure(candidate(bullets)) <= maxHeight
  if (!fits([])) throw new Error(`Slide title cannot fit: ${slide.title}`)
  if (fits(slide.bullets)) return [slide]
  let bullets: DeckBullet[] = []
  function append(bullet: DeckBullet) {
    if (!fits([bullet])) throw new Error(`Slide span cannot fit: ${bullet.spanId ?? bullet.id}`)
    if (bullets.length && !fits([...bullets, bullet])) {
      result.push(candidate(bullets))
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
  if (bullets.length) result.push(candidate(bullets))
  return result
}
