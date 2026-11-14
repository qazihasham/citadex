import type { Deck, DeckSlide, ThemeValues } from '../../../shared/deck'
import type { Aspect, Bullet, SceneState, Slide } from './timeline'
import { canvasSize, columnWidths, fitImage, type Size } from './layout'
import { splitOverflow } from './overflow'
import { installSceneStyles } from './styles'

const imageSizes = new Map<string, Size>()
export type ScenePageOptions = { aspect: Aspect }

/** The same markup for deck pages, previews, PDF pages and timeline frames. */
export function renderDeckPage(deck: Deck, pageIndex: number, options: ScenePageOptions, documentRef: Document = document): HTMLElement {
  const page = deck.slides[pageIndex]
  if (!page) throw new Error(`No slide at index ${pageIndex}`)
  const slide = deckScene(page, pageIndex)
  return buildScene(slide, stillState(slide, options.aspect), deck.theme, documentRef)
}

/** Draw only the supplied state. The caller owns time, playback and capture. */
export function renderSceneState(host: HTMLElement, state: SceneState, theme: ThemeValues): void {
  host.replaceChildren()
  const size = canvasSize(state.aspect)
  Object.assign(host.style, { position: 'relative', overflow: 'hidden', width: `${size.width}px`, height: `${size.height}px` })
  if (!state.slide) return
  if (state.transition?.fromSlide) {
    const previous = state.transition.fromSlide
    const section = buildScene(previous, stillState(previous, state.aspect), theme, host.ownerDocument)
    host.append(section)
    layoutScene(section)
    const progress = eased(state.transition.progress, token(section, state.transition.type === 'crossfade' ? '--at-ease-fade' : '--at-ease-move'))
    section.style.opacity = String(1 - progress)
  }
  const section = buildScene(state.slide, state, theme, host.ownerDocument)
  host.append(section)
  section.style.position = 'absolute'
  section.style.inset = '0'
  paintState(section, state)
  layoutScene(section)
}

function deckScene(slide: DeckSlide, index: number): Slide {
  return {
    id: `page-${index}`, title: slide.title, kicker: slide.kicker, enterAt: 0, cues: [], citations: slide.citations,
    bullets: slide.bullets.map(bullet => ({ ...bullet, at: 0 })),
    ...(slide.picture?.kind === 'source-figure' ? { figure: slide.picture } : {}),
    ...(slide.picture?.kind === 'illustration' ? { illustration: slide.picture } : {}),
  }
}

function stillState(slide: Slide, aspect: Aspect): SceneState {
  return { time: 0, aspect, slide, bullets: slide.bullets.map(bullet => ({ ...bullet, progress: 1, highlightProgress: 1 })), laser: null, reveal: null, transition: null }
}

function buildScene(slide: Slide, state: SceneState, theme: ThemeValues, documentRef: Document): HTMLElement {
  installSceneStyles(documentRef)
  const canvas = canvasSize(state.aspect)
  const section = documentRef.createElement('section')
  const media = slide.illustration ?? slide.figure
  section.className = `scene${media ? ' has-media' : ''}`
  section.dataset.artifactTheme = theme.id ?? 'custom'
  section.dataset.aspect = state.aspect
  section.setAttribute('aria-label', slide.title)
  section.style.width = `${canvas.width}px`
  section.style.height = `${canvas.height}px`
  for (const [name, value] of Object.entries({ ...theme.tokens, ...(state.aspect === 'portrait' ? theme.portraitTokens : {}) })) section.style.setProperty(`--${name}`, value)
  if (state.aspect === 'landscape') section.style.gridTemplateColumns = media ? '55% minmax(0, 1fr)' : '70%'
  const copy = documentRef.createElement('div')
  copy.className = 'scene-copy'
  const heading = documentRef.createElement('header')
  heading.className = 'scene-heading'
  if (slide.kicker) {
    const kicker = documentRef.createElement('p')
    kicker.className = 'scene-kicker'
    kicker.textContent = slide.kicker
    heading.append(kicker)
  }
  const title = documentRef.createElement('h2')
  title.className = 'scene-title'
  title.textContent = slide.title
  heading.append(title)
  copy.append(heading)
  const list = documentRef.createElement('ul')
  list.className = 'scene-bullets'
  // Reserve every row, including not-yet-visible bullets, so seeking never
  // changes the layout or silently discards the last portrait bullets.
  for (const bullet of slide.bullets) {
    const item = documentRef.createElement('li')
    item.className = 'scene-bullet'
    if (bullet.id) item.dataset.spanId = bullet.spanId ?? bullet.id
    appendBulletText(item, bullet)
    for (const marker of bullet.citationMarkers ?? []) {
      const citation = documentRef.createElement('sup')
      citation.className = 'scene-citation'
      citation.textContent = `[${marker}]`
      citation.title = slide.citations?.find(entry => entry.marker === marker)?.label ?? marker
      item.append(citation)
    }
    if (bullet.subBullets?.length) {
      const nested = documentRef.createElement('ul')
      nested.className = 'scene-bullets scene-sub-bullets'
      for (const sub of bullet.subBullets) {
        const child = documentRef.createElement('li')
        child.className = 'scene-bullet'
        child.dataset.spanId = sub.spanId ?? sub.id
        child.textContent = sub.text
        nested.append(child)
      }
      item.append(nested)
    }
    list.append(item)
  }
  copy.append(list)
  section.append(copy)
  if (media) {
    const frame = documentRef.createElement('figure')
    frame.className = `scene-media ${slide.figure ? 'scene-figure' : 'scene-illustration'}`
    const box = documentRef.createElement('div')
    box.className = 'scene-image-box'
    const image = documentRef.createElement('img')
    image.src = media.src
    image.alt = slide.figure?.credit ?? media.alt
    box.append(image)
    frame.append(box)
    if (slide.figure) {
      const credit = documentRef.createElement('figcaption')
      credit.className = 'scene-credit'
      credit.textContent = slide.figure.credit
      frame.append(credit)
    }
    section.append(frame)
  }
  paintState(section, state)
  return section
}

function paintState(section: HTMLElement, state: SceneState): void {
  const enterEase = token(section, '--at-ease-enter')
  const items = section.querySelectorAll<HTMLElement>('.scene-copy > .scene-bullets > li')
  state.slide?.bullets.forEach((bullet, index) => {
    const visible = state.bullets.find(entry => bullet.id ? entry.id === bullet.id : entry.text === bullet.text && entry.at === bullet.at)
    const item = items[index]
    if (!item) return
    const progress = eased(visible?.progress ?? 0, enterEase)
    item.style.opacity = String(progress)
    item.setAttribute('aria-hidden', String(progress === 0))
    item.style.transform = `translateY(calc(var(--at-gap-title) / 3 * ${1 - progress}))`
    const sweep = item.querySelector<HTMLElement>('.scene-highlight-sweep')
    if (sweep) sweep.style.clipPath = `inset(0 ${(1 - eased(visible?.highlightProgress ?? 0, enterEase)) * 100}% 0 0)`
  })
  if (state.transition) {
    const progress = eased(state.transition.progress, token(section, state.transition.type === 'crossfade' ? '--at-ease-fade' : '--at-ease-move'))
    section.style.opacity = String(progress)
    if (state.transition.type === 'push') section.style.transform = `translateX(${(1 - progress) * -8}%)`
    if (state.transition.type === 'wipe') section.style.clipPath = state.aspect === 'portrait'
      ? `inset(0 0 ${(1 - progress) * 100}% 0)` : `inset(0 ${(1 - progress) * 100}% 0 0)`
  }
  const image = section.querySelector<HTMLElement>('.scene-illustration img')
  if (image && state.reveal) {
    const reveal = eased(state.reveal.progress, token(section, '--at-ease-move')) * 100
    image.style.clipPath = state.aspect === 'portrait' ? `inset(0 0 ${100 - reveal}% 0)` : `inset(0 ${100 - reveal}% 0 0)`
  }
}

/** Wait for local fonts and pictures before measuring or capturing a Scene. */
export async function prepareScene(section: HTMLElement): Promise<void> {
  if (!section.isConnected) throw new Error('Mount the Scene in a window before measuring it')
  const documentRef = section.ownerDocument
  const fonts = documentRef.fonts
  await Promise.all([
    fonts.load(`${token(section, '--at-weight-title')} ${token(section, '--at-text-title')} ${token(section, '--at-font-display')}`),
    fonts.load(`${token(section, '--at-weight-body')} ${token(section, '--at-text-bullet')} ${token(section, '--at-font-body')}`),
    fonts.load(`${token(section, '--at-weight-strong')} ${token(section, '--at-text-bullet')} ${token(section, '--at-font-body')}`),
    ...Array.from(section.querySelectorAll('img'), async image => {
      await image.decode()
      imageSizes.set(image.src, { width: image.naturalWidth, height: image.naturalHeight })
    }),
  ])
  await fonts.ready
  layoutScene(section)
}

function layoutScene(section: HTMLElement): void {
  const value = (name: string) => parseFloat(token(section, name)) || 0
  const canvas = canvasSize(section.dataset.aspect as Aspect)
  const safeWidth = canvas.width - value('--at-safe-x') * 2
  const safeHeight = canvas.height - value('--at-safe-y') * 2
  const portrait = section.dataset.aspect === 'portrait'
  const frame = section.querySelector<HTMLElement>('.scene-media')
  const columns = columnWidths(safeWidth, value('--at-gap-column'), Boolean(frame))
  if (!portrait) section.style.gridTemplateColumns = frame ? `${columns.text}px ${columns.media}px` : `${columns.text}px`
  const image = frame?.querySelector('img')
  if (!frame || !image) return
  const natural = imageSizes.get(image.src)
  if (!natural) return
  const availableHeight = portrait ? safeHeight - copyHeight(section) - value('--at-gap-column') : safeHeight
  const maxWidth = portrait ? safeWidth : columns.media
  const credit = frame.querySelector<HTMLElement>('.scene-credit')
  const box = frame.querySelector<HTMLElement>('.scene-image-box')!
  frame.style.width = `${maxWidth}px`
  for (let pass = 0; pass < 3; pass++) {
    const border = parseFloat(section.ownerDocument.defaultView!.getComputedStyle(frame).borderLeftWidth) || 0
    const fitted = fitImage(natural, { x: 0, y: 0, width: maxWidth - border * 2, height: Math.max(0, availableHeight - (credit?.offsetHeight ?? 0) - border * 2) })
    frame.style.width = `${fitted.width + border * 2}px`
    box.style.width = `${fitted.width}px`
    box.style.height = `${fitted.height}px`
  }
}

function copyHeight(section: HTMLElement): number {
  const title = section.querySelector<HTMLElement>('.scene-title')!
  const kicker = section.querySelector<HTMLElement>('.scene-kicker')
  const list = section.querySelector<HTMLElement>('.scene-copy > .scene-bullets')!
  return title.offsetHeight + (kicker ? kicker.offsetHeight + parseFloat(token(section, '--at-gap-bullet')) : 0) + (list.childElementCount ? parseFloat(token(section, '--at-gap-title')) + list.offsetHeight : 0)
}

/** Browser adapter around the pure splitter; every candidate is measured at its final font size. */
export async function paginateDeck(deck: Deck, aspect: Aspect, host: HTMLElement): Promise<Deck> {
  const slides: DeckSlide[] = []
  try {
    for (const slide of deck.slides) {
      const candidate = { ...deck, slides: [slide] }
      const initial = renderDeckPage(candidate, 0, { aspect }, host.ownerDocument)
      host.replaceChildren(initial)
      await prepareScene(initial)
      const maxHeight = canvasSize(aspect).height - parseFloat(token(initial, '--at-safe-y')) * 2
      const measure = (page: DeckSlide) => {
        const section = renderDeckPage({ ...candidate, slides: [page] }, 0, { aspect }, host.ownerDocument)
        host.replaceChildren(section)
        layoutScene(section)
        const title = section.querySelector<HTMLElement>('.scene-title')!
        const titleStyle = section.ownerDocument.defaultView!.getComputedStyle(title)
        if (title.offsetHeight > parseFloat(titleStyle.lineHeight) * 2 + 1) return Infinity
        const frame = section.querySelector<HTMLElement>('.scene-media')
        const credit = section.querySelector<HTMLElement>('.scene-credit')
        return copyHeight(section) + (aspect === 'portrait' && frame ? parseFloat(token(section, '--at-gap-column')) + (credit?.offsetHeight ?? 0) + 1 : 0)
      }
      slides.push(...splitOverflow(slide, measure, maxHeight, { aspect, bulletLimit: deck.style.bulletLimit }))
    }
  } finally { host.replaceChildren() }
  return { ...deck, slides }
}

function token(section: HTMLElement, name: string): string {
  return section.ownerDocument.defaultView!.getComputedStyle(section).getPropertyValue(name).trim()
}

function appendBulletText(item: HTMLElement, bullet: Bullet): void {
  const index = bullet.highlight ? bullet.text.indexOf(bullet.highlight) : -1
  if (!bullet.highlight || index < 0) { appendStrongText(item, bullet.text, bullet.strong ?? []); return }
  appendStrongText(item, bullet.text.slice(0, index), bullet.strong ?? [])
  const highlight = item.ownerDocument.createElement('span')
  highlight.className = 'scene-highlight'
  const sweep = item.ownerDocument.createElement('span')
  sweep.className = 'scene-highlight-sweep'
  sweep.setAttribute('aria-hidden', 'true')
  const text = item.ownerDocument.createElement('span')
  text.className = 'scene-highlight-text'
  appendStrongText(text, bullet.highlight, bullet.strong ?? [])
  highlight.append(sweep, text)
  item.append(highlight)
  appendStrongText(item, bullet.text.slice(index + bullet.highlight.length), bullet.strong ?? [])
}

function appendStrongText(element: HTMLElement, text: string, strongTexts: string[]): void {
  if (!strongTexts.length) { element.append(element.ownerDocument.createTextNode(text)); return }
  const pattern = new RegExp(`(${strongTexts.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g')
  for (const fragment of text.split(pattern)) {
    if (strongTexts.includes(fragment)) {
      const strong = element.ownerDocument.createElement('strong')
      strong.textContent = fragment
      element.append(strong)
    } else element.append(element.ownerDocument.createTextNode(fragment))
  }
}

/** Evaluate the spike's CSS easing from absolute progress, without timers. */
function eased(progress: number, css: string): number {
  if (progress <= 0 || progress >= 1) return progress
  const controls = css === 'ease' ? [0.25, 0.1, 0.25, 1] : css.match(/-?(?:\d*\.)?\d+/g)?.map(Number)
  if (!controls || controls.length !== 4) return progress
  const [x1, y1, x2, y2] = controls
  const coordinate = (t: number, first: number, second: number) => 3 * (1 - t) ** 2 * t * first + 3 * (1 - t) * t ** 2 * second + t ** 3
  let low = 0
  let high = 1
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2
    if (coordinate(middle, x1, x2) < progress) low = middle
    else high = middle
  }
  return coordinate((low + high) / 2, y1, y2)
}
