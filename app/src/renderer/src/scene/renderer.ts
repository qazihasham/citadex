import type { Deck, DeckPicture, DeckSlide, SourceDeckPage, ThemeValues } from '../../../shared/deck'
import type { Aspect, Bullet, SceneState, Slide } from './timeline'
import { deckScene } from './deck-scene'
import { canvasSize, columnWidths, emphasisRingGeometry, fitImage, fitSourcePage, type Size } from './layout'
import { isDeckSlideTitleDrawn, splitOverflow } from './overflow'
import { installSceneStyles } from './styles'
import { codeRangeBox, fitCodeListing, tokenizeCodeListing } from './code'

const imageSizes = new Map<string, Size>()
export type ScenePageOptions = { aspect: Aspect }
export type SourceDeckCue = { type: 'laser' | 'emphasis' | 'highlight'; spanId: string }
export type SourceDeckPageOptions = { aspect: Aspect; cues?: SourceDeckCue[] }

/** The same markup for deck pages, previews, PDF pages and timeline frames. */
export function renderDeckPage(deck: Deck, pageIndex: number, options: ScenePageOptions, documentRef: Document = document): HTMLElement {
  const page = deck.slides[pageIndex]
  if (!page) throw new Error(`No slide at index ${pageIndex}`)
  const slide = deckScene(page, pageIndex)
  return buildScene(slide, stillState(slide, options.aspect), deck.theme, documentRef)
}

/** Draw an imported Source page without applying an Artifact theme or illustrations. */
export function renderSourceDeckPage(page: SourceDeckPage, options: SourceDeckPageOptions, documentRef: Document = document): HTMLElement {
  installSceneStyles(documentRef)
  const canvas = canvasSize(options.aspect)
  const section = documentRef.createElement('section')
  section.className = 'scene-source-page'
  section.dataset.aspect = options.aspect
  section.dataset.artifactTheme = 'source'
  section.style.width = `${canvas.width}px`
  section.style.height = `${canvas.height}px`
  const image = documentRef.createElement('img')
  image.className = 'scene-source-image'
  image.src = page.image
  image.alt = ''
  image.setAttribute('aria-hidden', 'true')
  section.append(image)

  const fitted = fitSourcePage({ width: page.width, height: page.height }, { x: 0, y: 0, ...canvas })
  for (const cue of options.cues ?? []) {
    const span = page.spans.find(candidate => candidate.id === cue.spanId)
    if (!span) continue
    const box = fitted.spanBox(span.box)
    if (cue.type === 'laser') {
      const pointer = documentRef.createElementNS('http://www.w3.org/2000/svg', 'svg')
      pointer.classList.add('scene-code-pointer')
      pointer.setAttribute('data-span-id', span.id)
      pointer.setAttribute('viewBox', `0 0 ${canvas.width} ${canvas.height}`)
      pointer.setAttribute('aria-hidden', 'true')
      const centerX = box.x + box.width / 2
      const centerY = box.y + box.height / 2
      for (const className of ['scene-code-laser-halo', 'scene-code-laser']) {
        const dot = documentRef.createElementNS(pointer.namespaceURI, 'circle')
        dot.setAttribute('class', className)
        dot.setAttribute('cx', String(centerX))
        dot.setAttribute('cy', String(centerY))
        dot.setAttribute('r', className === 'scene-code-laser-halo' ? 'var(--at-laser-size)' : 'calc(var(--at-laser-size) / 2)')
        pointer.append(dot)
      }
      section.append(pointer)
    } else if (cue.type === 'emphasis') {
      const pointer = documentRef.createElementNS('http://www.w3.org/2000/svg', 'svg')
      pointer.classList.add('scene-code-pointer')
      pointer.setAttribute('data-span-id', span.id)
      pointer.setAttribute('viewBox', `0 0 ${canvas.width} ${canvas.height}`)
      pointer.setAttribute('aria-hidden', 'true')
      const geometry = emphasisRingGeometry([span.box.x / page.width, span.box.y / page.height,
        span.box.width / page.width, span.box.height / page.height], { width: page.width, height: page.height },
      { x: 0, y: 0, width: canvas.width, height: canvas.height },
      parseFloat(token(section, '--at-emphasis-size')), parseFloat(token(section, '--at-emphasis-clearance')), parseFloat(token(section, '--at-stroke')))
      const ring = documentRef.createElementNS(pointer.namespaceURI, 'ellipse')
      ring.classList.add('scene-code-emphasis')
      ring.setAttribute('data-span-id', span.id)
      ring.setAttribute('cx', String(geometry.x))
      ring.setAttribute('cy', String(geometry.y))
      ring.setAttribute('rx', String(geometry.width / 2))
      ring.setAttribute('ry', String(geometry.height / 2))
      ring.setAttribute('pathLength', '1')
      ring.setAttribute('stroke-dasharray', '1')
      pointer.append(ring)
      section.append(pointer)
    } else {
      const highlight = documentRef.createElement('span')
      highlight.className = 'scene-code-highlight'
      highlight.dataset.spanId = span.id
      Object.assign(highlight.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` })
      section.append(highlight)
    }
  }
  return section
}

/** Draw only the supplied state. The caller owns time, playback and capture. */
export function renderSceneState(host: HTMLElement, state: SceneState, theme: ThemeValues): void {
  host.replaceChildren()
  const size = canvasSize(state.aspect)
  Object.assign(host.style, { position: 'relative', overflow: 'hidden', width: `${size.width}px`, height: `${size.height}px` })
  if (!state.slide) return
  if (state.transition?.fromSlide) {
    const previous = state.transition.fromSlide
    const section = buildScene(previous, stillState(previous, state.aspect, state.showCitations), theme, host.ownerDocument)
    hideCitations(section, state)
    host.append(section)
    layoutScene(section)
    const progress = eased(state.transition.progress, token(section, state.transition.type === 'crossfade' ? '--at-ease-fade' : '--at-ease-move'))
    section.style.opacity = String(1 - progress)
  }
  const section = buildScene(state.slide, state, theme, host.ownerDocument)
  hideCitations(section, state)
  host.append(section)
  section.style.position = 'absolute'
  section.style.inset = '0'
  paintState(section, state)
  layoutScene(section)
  paintCodePointer(section, state)
  paintSpanPointers(section, state)
}

/** Citations off hides the markers on slide text; the Sources slide and credits always show. */
function hideCitations(section: HTMLElement, state: SceneState): void {
  if (state.showCitations !== false || section.dataset.layout === 'Sources') return
  for (const marker of section.querySelectorAll<HTMLElement>('.scene-citation')) {
    if (!marker.closest('.scene-credit, .scene-picture-credit, .scene-code-credit')) marker.hidden = true
  }
}

function findSpan(section: HTMLElement, spanId: string): HTMLElement | undefined {
  return Array.from(section.querySelectorAll<HTMLElement>('[data-span-id]')).find(element => element.dataset.spanId === spanId)
}

function stillState(slide: Slide, aspect: Aspect, showCitations?: boolean): SceneState {
  return { time: 0, aspect, slide, bullets: slide.bullets.map(bullet => ({ ...bullet, progress: 1, highlightProgress: 1 })), laser: null, reveal: null, transition: null, numberProgress: 1, showCitations }
}

const sourcePages = new WeakMap<HTMLElement, Extract<DeckSlide, { layout: 'SourcePage' }>>()

/**
 * A Slides to video page: the Source page image letterboxed on the matte, with each text span an invisible target at its
 * box so cues land on the real text. Geometry is set by `layoutSourcePage`, once the Scene is in a window and tokens resolve.
 */
function buildSourcePage(slide: Slide, page: Extract<DeckSlide, { layout: 'SourcePage' }>, state: SceneState, theme: ThemeValues, documentRef: Document): HTMLElement {
  installSceneStyles(documentRef)
  const canvas = canvasSize(state.aspect)
  const section = documentRef.createElement('section')
  section.className = 'scene scene-source-slide'
  section.dataset.layout = 'SourcePage'
  section.dataset.artifactTheme = theme.id ?? 'custom'
  section.dataset.aspect = state.aspect
  section.setAttribute('aria-label', slide.title)
  section.style.width = `${canvas.width}px`
  section.style.height = `${canvas.height}px`
  for (const [name, value] of Object.entries({ ...theme.tokens, ...(state.aspect === 'portrait' ? theme.portraitTokens : {}) })) section.style.setProperty(`--${name}`, value)
  sourcePages.set(section, page)
  const image = documentRef.createElement('img')
  image.className = 'scene-source-image'
  image.src = page.image
  image.alt = ''
  image.setAttribute('aria-hidden', 'true')
  section.append(image)
  if (!page.imageOnly) for (const span of page.spans) {
    const target = documentRef.createElement('div')
    target.className = 'scene-source-span'
    target.dataset.spanId = span.id
    section.append(target)
  }
  // With citations on, the line has its own strip under the page, so it is over the matte and never over page text.
  if (state.showCitations !== false && page.citations.length) {
    const line = documentRef.createElement('p')
    line.className = 'scene-source-citations'
    appendCitations(line, page.citations.map(citation => citation.marker), page.citations)
    section.append(line)
  }
  layoutSourcePage(section)
  return section
}

/** Fit the page above the citation strip and put every span target on its box; a pure function of the page and the tokens. */
function layoutSourcePage(section: HTMLElement): void {
  const page = sourcePages.get(section)
  if (!page) return
  const value = (name: string) => parseFloat(token(section, name)) || 0
  const canvas = canvasSize(section.dataset.aspect as Aspect)
  const line = section.querySelector<HTMLElement>('.scene-source-citations')
  const strip = line ? value('--at-text-caption') * value('--at-leading-body') + value('--at-gap-bullet') : 0
  const fitted = fitSourcePage({ width: page.width, height: page.height }, { x: 0, y: 0, width: canvas.width, height: canvas.height - strip })
  const place = (element: HTMLElement, box: { x: number; y: number; width: number; height: number }) =>
    Object.assign(element.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` })
  place(section.querySelector<HTMLElement>('.scene-source-image')!, fitted.image)
  for (const target of section.querySelectorAll<HTMLElement>('.scene-source-span')) {
    const span = page.spans.find(candidate => candidate.id === target.dataset.spanId)
    if (span) place(target, fitted.spanBox(span.box))
  }
  if (line) place(line, { x: 0, y: canvas.height - strip, width: canvas.width, height: strip })
}

function buildScene(slide: Slide, state: SceneState, theme: ThemeValues, documentRef: Document): HTMLElement {
  if (slide.layoutData?.layout === 'SourcePage') return buildSourcePage(slide, slide.layoutData, state, theme, documentRef)
  installSceneStyles(documentRef)
  const canvas = canvasSize(state.aspect)
  const section = documentRef.createElement('section')
  const media = slide.illustration ?? slide.figure
  section.className = `scene${media ? ' has-media' : ''}`
  const layout = slide.layoutData?.layout ?? (slide.layoutData?.kind === 'title' ? 'Title' : slide.layoutData?.kind === 'recap' ? 'Recap' : slide.layoutData?.kind === 'Sources' ? 'Sources' : 'Bullets')
  const centredLayout = layout === 'Statement' || layout === 'Question' || layout === 'Quote' || layout === 'Closing'
  section.dataset.layout = layout
  section.dataset.artifactTheme = theme.id ?? 'custom'
  section.dataset.aspect = state.aspect
  if (layout === 'Title' && state.aspect === 'portrait') section.classList.add('scene-title-top-third')
  section.setAttribute('aria-label', slide.title)
  section.style.width = `${canvas.width}px`
  section.style.height = `${canvas.height}px`
  for (const [name, value] of Object.entries({ ...theme.tokens, ...(state.aspect === 'portrait' ? theme.portraitTokens : {}) })) section.style.setProperty(`--${name}`, value)
  if (state.aspect === 'landscape') {
    const safeWidth = canvas.width - parseFloat(token(section, '--at-safe-x')) * 2
    const columns = columnWidths(safeWidth, parseFloat(token(section, '--at-gap-column')), Boolean(media), layout)
    section.style.gridTemplateColumns = media ? layout === 'Picture and text' ? `${columns.media}px ${columns.text}px` : `${columns.text}px ${columns.media}px` : `${columns.text}px`
  }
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
  const fields = slide.layoutData as (DeckSlide & Record<string, unknown>) | undefined
  const titleDrawn = layout !== 'Statement' && layout !== 'Question' && layout !== 'Full picture'
  if (titleDrawn) {
    const title = documentRef.createElement('h2')
    title.className = 'scene-title'
    if (fields?.spanIds?.title) title.dataset.spanId = fields.spanIds.title
    title.textContent = layout === 'Section divider' ? String(fields?.sectionTitle ?? slide.title) : slide.title
    title.classList.add(`scene-title-${layout.toLowerCase().replaceAll(' ', '-')}`)
    if (layout === 'Title') {
      const rule = documentRef.createElement('div')
      rule.className = 'scene-title-rule'
      rule.setAttribute('aria-hidden', 'true')
      heading.append(rule)
    }
    heading.append(title)
  }
  if (heading.childElementCount) copy.append(heading)
  const list = documentRef.createElement('ul')
  list.className = 'scene-bullets'
  // Reserve every row, including not-yet-visible bullets, so seeking never
  // changes the layout or silently discards the last portrait bullets.
  for (const bullet of slide.bullets) {
    const item = documentRef.createElement('li')
    item.className = 'scene-bullet'
    if (bullet.id) item.dataset.spanId = bullet.spanId ?? bullet.id
    appendBulletText(item, bullet)
    appendCitations(item, bullet.citationMarkers ?? [], slide.citations)
    if (bullet.subBullets?.length) {
      const nested = documentRef.createElement('ul')
      nested.className = 'scene-bullets scene-sub-bullets'
      for (const sub of bullet.subBullets) {
        const child = documentRef.createElement('li')
        child.className = 'scene-bullet'
        child.dataset.spanId = sub.spanId ?? sub.id
        child.textContent = sub.text
        appendCitations(child, sub.citationMarkers ?? [], slide.citations)
        nested.append(child)
      }
      item.append(nested)
    }
    list.append(item)
  }
  copy.append(list)
  if (fields && layout !== 'Bullets' && layout !== 'Recap' && layout !== 'Sources') {
    const layoutContent = renderLayoutContent(fields, documentRef, state.aspect)
    if (layout === 'Section divider' && state.aspect === 'portrait') copy.insertBefore(layoutContent, heading)
    else copy.append(layoutContent)
  }
  if (centredLayout) {
    copy.classList.add('scene-centered-copy')
    copy.style.width = '100%'
    copy.style.height = '100%'
  }
  section.append(copy)
  if (media) {
    const frame = documentRef.createElement('figure')
    frame.className = `scene-media ${slide.figure ? 'scene-figure' : 'scene-illustration'}`
    const box = documentRef.createElement('div')
    box.className = 'scene-image-box'
    const image = documentRef.createElement('img')
    image.src = media.src
    image.alt = slide.figure?.credit ?? media.alt
    image.style.objectFit = slide.figure ? 'contain' : layout === 'Full picture' ? 'cover' : 'contain'
    box.append(image)
    frame.append(box)
    if (slide.figure) {
      const credit = documentRef.createElement('figcaption')
      credit.className = 'scene-credit'
      if (fields?.spanIds?.caption) credit.dataset.spanId = fields.spanIds.caption
      credit.textContent = slide.figure.credit
      frame.append(credit)
    }
    section.append(frame)
  }
  if (layout === 'Picture with caption' && !slide.figure && typeof fields?.caption === 'string') {
    const caption = documentRef.createElement('p')
    caption.className = 'scene-picture-caption'
    if (fields.spanIds?.caption) caption.dataset.spanId = fields.spanIds.caption
    caption.textContent = fields.caption
    section.append(caption)
  }
  paintState(section, state)
  return section
}

function renderLayoutContent(slide: DeckSlide & Record<string, unknown>, documentRef: Document, aspect: Aspect): HTMLElement {
  const layout = slide.layout
  const content = documentRef.createElement('div')
  content.className = `scene-layout scene-layout-${String(layout).toLowerCase().replaceAll(' ', '-')}`
  const cite = (node: HTMLElement, path: string) => appendCitations(node, slide.fieldCitationMarkers?.[path] ?? [], slide.citations)
  // Video cues and reveals find a Target by the span id saved with the deck (videoTargets).
  const tagSpan = <T extends HTMLElement>(node: T, path: string): T => { const id = slide.spanIds?.[path]; if (id) node.dataset.spanId = id; return node }
  const add = (tag: string, className: string, text: string, path?: string) => { const node = documentRef.createElement(tag); node.className = className; node.textContent = text; if (path) { cite(node, path); tagSpan(node, path) } content.append(node); return node }
  if (layout === 'Title') {
    add('p', 'scene-hero-subtitle', String(slide.subtitle ?? ''), 'subtitle')
    if (slide.notebookName) add('p', 'scene-label', String(slide.notebookName))
  } else if (layout === 'Agenda') {
    for (const [index, item] of ((slide.sections as Array<{ number: number | string; title: string }> | undefined) ?? []).entries()) { const row = tagSpan(documentRef.createElement('p'), `sections.${index}`); row.className = 'scene-agenda-item'; const number = documentRef.createElement('span'); number.textContent = String(item.number); const text = documentRef.createElement('span'); text.textContent = item.title; cite(text, `sections.${index}.title`); row.append(number, text); content.append(row) }
  } else if (layout === 'Section divider') {
    add('p', 'scene-divider-number', String(slide.sectionNumber ?? ''))
  } else if (layout === 'Statement') add('p', 'scene-statement', String(slide.statement ?? ''), 'statement')
  else if (layout === 'Quote') { add('p', 'scene-quote-mark', '“'); add('blockquote', 'scene-quote', String(slide.quote ?? ''), 'quote'); add('p', 'scene-quote-credit', String(slide.credit ?? '')) }
  else if (layout === 'Definition') { add('p', 'scene-definition-term', String(slide.term ?? ''), 'term'); add('p', 'scene-definition', String(slide.definition ?? ''), 'definition') }
  else if (layout === 'Question') { add('p', 'scene-question-mark', '?'); add('p', 'scene-question', String(slide.question ?? ''), 'question') }
  else if (layout === 'Big number') {
    content.classList.add(`scene-big-number-${aspect}`)
    const primary = tagSpan(documentRef.createElement('div'), 'figure')
    primary.className = 'scene-big-number-primary'
    const figure = documentRef.createElement('p')
    figure.className = 'scene-number'
    figure.textContent = String(slide.figure ?? '')
    cite(figure, 'figure')
    const label = documentRef.createElement('p')
    label.className = 'scene-label'
    label.textContent = String(slide.label ?? '')
    cite(label, 'label')
    primary.append(figure, label)
    const context = tagSpan(documentRef.createElement('p'), 'context')
    context.className = 'scene-context scene-big-number-context'
    context.textContent = String(slide.context ?? '')
    cite(context, 'context')
    content.append(primary, context)
  }
  else if (layout === 'Number row') {
    const numbers = (slide.numbers as Array<{ value: string; label: string }> | undefined) ?? []
    const visible = aspect === 'portrait' ? numbers.slice(0, 3) : numbers
    for (const [index, number] of visible.entries()) { const item = tagSpan(documentRef.createElement('div'), `numbers.${index}.value`); item.className = 'scene-number-item'; const value = documentRef.createElement('p'); value.className = 'scene-number-row-value'; value.textContent = number.value; cite(value, `numbers.${index}.value`); const label = documentRef.createElement('p'); label.className = 'scene-label'; label.textContent = number.label; cite(label, `numbers.${index}.label`); item.append(value, label); content.append(item) }
  } else if (layout === 'Text and picture' || layout === 'Picture and text') {
    content.classList.add(`scene-media-copy-${aspect}`)
  } else if (layout === 'Full picture') {
    add('p', 'scene-full-picture-band', String(slide.title ?? ''))
  } else if (layout === 'Picture with caption') {
    // Caption is a Scene sibling after its frame so portrait layout can measure it.
  } else if (layout === 'Two pictures' || layout === 'Picture grid') {
    const pictures = (slide.pictures as Array<{ picture: DeckPicture; label: string }> | undefined) ?? []
    const visible = aspect === 'portrait' ? pictures.slice(0, 3) : pictures
    content.classList.add(`scene-pictures-${aspect}`)
    for (const item of visible) {
      const frame = documentRef.createElement('figure'); frame.className = `scene-picture-item${item.picture.kind === 'source-figure' ? ' scene-source-picture-item' : ''}`
      const image = documentRef.createElement('img'); image.src = item.picture.src; image.alt = item.picture.alt
      image.style.objectFit = item.picture.kind === 'source-figure' ? 'contain' : 'cover'
      const label = documentRef.createElement('figcaption'); label.textContent = item.label
      frame.append(image, label)
      if (item.picture.kind === 'source-figure') { const credit = documentRef.createElement('p'); credit.className = 'scene-picture-credit'; credit.textContent = item.picture.credit; frame.append(credit) }
      content.append(frame)
    }
    if (layout === 'Picture grid' && aspect === 'portrait') {
      const labels = (slide.pictureGridLabels as string[] | undefined) ?? pictures.map(item => item.label)
      for (const text of labels) {
        const label = documentRef.createElement('p')
        label.className = 'scene-grid-size-label'
        label.setAttribute('aria-hidden', 'true')
        label.textContent = text
        content.append(label)
      }
    }
  } else if (layout === 'Comparison') {
    const sides = (slide.sides as Array<{ heading: string; points: string[] }> | undefined) ?? []
    content.classList.add(`scene-comparison-${aspect}`)
    sides.forEach((side, index) => { const card = documentRef.createElement('section'); card.className = `scene-relation-card${index === 0 ? ' scene-comparison-first' : ' scene-comparison-second'}`; const heading = tagSpan(documentRef.createElement('h3'), `sides.${index}.heading`); heading.textContent = side.heading; cite(heading, `sides.${index}.heading`); card.append(heading); side.points.forEach((point, pointIndex) => { const p = tagSpan(documentRef.createElement('p'), `sides.${index}.points.${pointIndex}`); p.textContent = point; cite(p, `sides.${index}.points.${pointIndex}`); card.append(p) }); content.append(card) })
  } else if (layout === 'Pros and cons') {
    content.classList.add(`scene-pros-cons-${aspect}`)
    for (const [name, mark, values] of [['pros', '+', slide.pros], ['cons', '−', slide.cons]] as const) { const card = documentRef.createElement('section'); card.className = `scene-relation-card scene-${name}`; const heading = documentRef.createElement('h3'); const symbol = documentRef.createElement('span'); symbol.className = 'scene-pros-cons-mark'; symbol.textContent = mark; heading.append(symbol, documentRef.createTextNode(name === 'pros' ? 'Pros' : 'Cons')); card.append(heading); for (const [index, value] of ((values as string[] | undefined) ?? []).entries()) { const p = tagSpan(documentRef.createElement('p'), `${name}.${index}`); p.textContent = value; cite(p, `${name}.${index}`); card.append(p) } content.append(card) }
  } else if (layout === 'Steps') {
    const steps = (slide.steps as string[] | undefined) ?? []
    const visible = aspect === 'portrait' ? steps.slice(0, 3) : steps
    content.classList.add(`scene-steps-${aspect}`)
    visible.forEach((step, index) => { const item = tagSpan(documentRef.createElement('div'), `steps.${index}`); item.className = 'scene-step'; const number = documentRef.createElement('span'); number.className = 'scene-step-number'; number.textContent = String(index + 1); const text = documentRef.createElement('p'); text.textContent = step; cite(text, `steps.${index}`); item.append(number, text); if (index < visible.length - 1) { const arrow = documentRef.createElement('span'); arrow.className = 'scene-connector scene-step-connector'; arrow.setAttribute('aria-hidden', 'true'); item.append(arrow) } content.append(item) })
  } else if (layout === 'Timeline') {
    const points = (slide.points as Array<{ date: string; text: string }> | undefined) ?? []
    const visible = aspect === 'portrait' ? points.slice(0, 3) : points
    content.classList.add(`scene-timeline-${aspect}`)
    if (aspect === 'landscape') content.style.gridTemplateColumns = `repeat(${visible.length}, minmax(0, 1fr))`
    visible.forEach((point, index) => { const item = tagSpan(documentRef.createElement('div'), `points.${index}`); item.className = 'scene-timeline-point'; if (aspect === 'landscape') item.style.gridColumn = String(index + 1); const dot = documentRef.createElement('span'); dot.className = 'scene-timeline-dot'; const date = documentRef.createElement('p'); date.className = 'scene-timeline-date'; date.textContent = point.date; cite(date, `points.${index}.date`); const text = documentRef.createElement('p'); text.textContent = point.text; cite(text, `points.${index}.text`); item.append(dot, date, text); content.append(item) })
  } else if (layout === 'Cards') {
    const cards = (slide.cards as Array<{ heading: string; text: string }> | undefined) ?? []
    const visible = aspect === 'portrait' ? cards.slice(0, 3) : cards
    content.classList.add(`scene-cards-${aspect}`)
    visible.forEach((cardData, index) => { const card = tagSpan(documentRef.createElement('section'), `cards.${index}`); card.className = 'scene-relation-card scene-info-card'; const heading = documentRef.createElement('h3'); heading.textContent = cardData.heading; cite(heading, `cards.${index}.heading`); const text = documentRef.createElement('p'); text.textContent = cardData.text; cite(text, `cards.${index}.text`); card.append(heading, text); content.append(card) })
  } else if (layout === 'Cause and effect') {
    const effects = (slide.effects as string[] | undefined) ?? []
    const visible = aspect === 'portrait' ? effects.slice(0, 3) : effects
    content.classList.add(`scene-cause-effect-${aspect}`)
    const cause = tagSpan(documentRef.createElement('section'), 'cause'); cause.className = 'scene-relation-card scene-cause'; cause.textContent = String(slide.cause ?? ''); cite(cause, 'cause')
    const connector = documentRef.createElement('span'); connector.className = aspect === 'portrait' ? 'scene-connector scene-cause-connector' : 'scene-cause-connector'; connector.setAttribute('aria-hidden', 'true')
    const result = documentRef.createElement('div'); result.className = 'scene-effects'
    for (const [index, effect] of visible.entries()) {
      const arrow = documentRef.createElement('span'); arrow.className = 'scene-connector scene-effect-connector'; arrow.setAttribute('aria-hidden', 'true')
      const card = tagSpan(documentRef.createElement('section'), `effects.${index}`); card.className = 'scene-relation-card scene-effect'; card.textContent = effect; cite(card, `effects.${index}`)
      if (aspect === 'portrait') {
        const row = documentRef.createElement('div'); row.className = 'scene-effect-row'; row.append(arrow, card); result.append(row)
      } else { connector.append(arrow); result.append(card) }
    }
    content.append(cause, connector, result)
  } else if (layout === 'Code') {
    const card = tagSpan(documentRef.createElement('div'), 'code')
    card.className = 'scene-code-card scene-relation-card'
    const lines = documentRef.createElement('div')
    lines.className = 'scene-code-lines'
    const numbers = slide.lineNumbers as Array<number | '…'>
    for (const [index, tokens] of tokenizeCodeListing(String(slide.code), String(slide.language)).entries()) {
      const row = documentRef.createElement('div')
      row.className = 'scene-code-line'
      row.dataset.lineNumber = String(numbers[index])
      const number = documentRef.createElement('span')
      number.className = 'scene-code-number'
      number.textContent = String(numbers[index])
      const code = documentRef.createElement('code')
      code.className = 'scene-code-text'
      for (const token of tokens) {
        const text = documentRef.createElement('span')
        text.className = `scene-code-${token.kind}`
        text.textContent = token.text
        code.append(text)
      }
      row.append(number, code)
      lines.append(row)
    }
    card.append(lines)
    content.append(card)
    const credit = add('p', 'scene-code-credit', String(slide.credit))
    appendCitations(credit, slide.citations.map(citation => citation.marker), slide.citations)
  } else if (layout === 'Closing') { add('p', 'scene-closing-takeaway', String(slide.takeaway ?? ''), 'takeaway'); if (slide.notebookName) add('p', 'scene-label', String(slide.notebookName)) }
  else if (layout === 'Two columns') {
    content.classList.add('scene-columns-wide')
    const columns = (slide.columns as Array<{ heading: string; bullets: string[] }> | undefined) ?? []
    for (const [index, column] of columns.entries()) { const box = documentRef.createElement('section'); box.className = 'scene-column'; const heading = tagSpan(documentRef.createElement('h3'), `columns.${index}.heading`); heading.textContent = column.heading; cite(heading, `columns.${index}.heading`); box.append(heading); for (const [bulletIndex, text] of column.bullets.entries()) { const p = tagSpan(documentRef.createElement('p'), `columns.${index}.bullets.${bulletIndex}`); p.textContent = text; cite(p, `columns.${index}.bullets.${bulletIndex}`); box.append(p) } content.append(box) }
  }
  if (layout === 'Statement' || layout === 'Question' || layout === 'Quote' || layout === 'Closing') content.classList.add('scene-centered-layout')
  return content
}

function paintState(section: HTMLElement, state: SceneState): void {
  const enterEase = token(section, '--at-ease-enter')
  const codeLines = section.querySelector<HTMLElement>('.scene-code-lines')
  codeLines?.querySelector('.scene-code-highlight')?.remove()
  if (codeLines && state.codeHighlight && state.slide?.layoutData?.layout === 'Code') {
    const box = codeRangeBox(state.slide.layoutData.lineNumbers, state.codeHighlight.lineRange)
    if (box) {
      const band = section.ownerDocument.createElement('span')
      band.className = 'scene-code-highlight'
      band.setAttribute('aria-hidden', 'true')
      band.style.top = `${box[1] * 100}%`
      band.style.height = `${box[3] * 100}%`
      band.style.clipPath = `inset(0 ${(1 - eased(state.codeHighlight.progress, enterEase)) * 100}% 0 0)`
      codeLines.prepend(band)
    }
  }
  const numberProgress = eased(state.numberProgress ?? 1, enterEase)
  for (const number of section.querySelectorAll<HTMLElement>('.scene-number, .scene-number-row-value')) {
    // A number revealed by a sentence scales in from that sentence; the Target around it fades and rises with the same progress.
    const part = state.parts?.find(item => item.spanId === number.closest<HTMLElement>('[data-span-id]')?.dataset.spanId)
    if (part) {
      number.style.removeProperty('opacity')
      number.style.transform = `scale(${0.96 + 0.04 * eased(part.progress, enterEase)})`
    } else {
      number.style.opacity = String(numberProgress)
      number.style.transform = `scale(${0.96 + 0.04 * numberProgress})`
    }
  }
  for (const part of state.parts ?? []) {
    const element = findSpan(section, part.spanId)
    if (!element) continue
    const progress = eased(part.progress, enterEase)
    element.style.opacity = String(progress)
    element.setAttribute('aria-hidden', String(progress === 0))
    element.style.transform = `translateY(calc(var(--at-gap-title) / 3 * ${1 - progress}))`
  }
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
  const title = section.querySelector<HTMLElement>('.scene-title')
  const titleStyle = title ? documentRef.defaultView!.getComputedStyle(title) : undefined
  const titleSize = titleStyle?.fontSize.endsWith('px') ? titleStyle.fontSize
    : token(section, section.dataset.layout === 'Title' ? '--at-text-hero' : '--at-text-title')
  await Promise.all([
    fonts.load(`${titleStyle?.fontWeight || token(section, '--at-weight-title')} ${titleSize} ${titleStyle?.fontFamily || token(section, '--at-font-display')}`, title?.textContent ?? ''),
    fonts.load(`${token(section, '--at-weight-body')} ${token(section, '--at-text-bullet')} ${token(section, '--at-font-body')}`),
    fonts.load(`${token(section, '--at-weight-strong')} ${token(section, '--at-text-bullet')} ${token(section, '--at-font-body')}`),
    ...Array.from(section.querySelectorAll<HTMLElement>('.scene-number, .scene-number-row-value'), figure => {
      const style = documentRef.defaultView!.getComputedStyle(figure)
      return fonts.load(`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`, figure.textContent ?? '')
    }),
    ...(section.dataset.layout === 'Code' ? [fonts.load(`${token(section, '--at-weight-body')} ${token(section, '--at-text-code')} ${token(section, '--at-font-code')}`)] : []),
    ...Array.from(section.querySelectorAll('img'), async image => {
      await image.decode()
      imageSizes.set(image.src, { width: image.naturalWidth, height: image.naturalHeight })
    }),
  ])
  await fonts.ready
  layoutScene(section)
}

function paintCodePointer(section: HTMLElement, state: SceneState): void {
  const laser = state.laser
  const lines = section.querySelector<HTMLElement>('.scene-code-lines')
  if (laser?.target !== 'code' || !lines || !laser.box) return
  const value = (name: string) => parseFloat(token(section, name))
  const canvas = canvasSize(state.aspect)
  const bounds = lines.getBoundingClientRect()
  const sectionBounds = section.getBoundingClientRect()
  const viewport = {
    x: bounds.width ? bounds.x - sectionBounds.x : value('--at-safe-x') + value('--at-pad-card') + value('--at-stroke') / 6,
    y: bounds.height ? bounds.y - sectionBounds.y : value('--at-safe-y'),
    width: bounds.width || canvas.width - 2 * (value('--at-safe-x') + value('--at-pad-card') + value('--at-stroke') / 6),
    height: bounds.height || lines.childElementCount * parseFloat(section.querySelector<HTMLElement>('.scene-code-card')!.style.fontSize) * value('--at-leading-code'),
  }
  const documentRef = section.ownerDocument
  const svg = documentRef.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.classList.add('scene-code-pointer')
  svg.setAttribute('viewBox', `0 0 ${canvas.width} ${canvas.height}`)
  svg.setAttribute('aria-hidden', 'true')
  const move = eased(laser.progress, token(section, '--at-ease-move'))
  const x = viewport.x + (laser.origin[0] + (laser.point[0] - laser.origin[0]) * move) * viewport.width
  const y = viewport.y + (laser.origin[1] + (laser.point[1] - laser.origin[1]) * move) * viewport.height
  for (const [className, radius] of state.showLaser === false ? [] : [['scene-code-laser-halo', value('--at-laser-size')], ['scene-code-laser', value('--at-laser-size') / 2]] as const) {
    const dot = documentRef.createElementNS(svg.namespaceURI, 'circle')
    dot.setAttribute('class', className)
    dot.setAttribute('cx', String(x))
    dot.setAttribute('cy', String(y))
    dot.setAttribute('r', String(radius))
    dot.setAttribute('opacity', String(laser.opacity))
    svg.append(dot)
  }
  const geometry = emphasisRingGeometry(laser.box, viewport, viewport, value('--at-emphasis-size'), value('--at-emphasis-clearance'), value('--at-stroke'))
  const progress = eased(laser.emphasisProgress, token(section, '--at-ease-enter'))
  const ring = documentRef.createElementNS(svg.namespaceURI, 'ellipse')
  ring.setAttribute('class', 'scene-code-emphasis')
  ring.setAttribute('cx', String(geometry.x))
  ring.setAttribute('cy', String(geometry.y))
  ring.setAttribute('rx', String(geometry.width / 2 * (0.9 + 0.1 * progress)))
  ring.setAttribute('ry', String(geometry.height / 2 * (0.9 + 0.1 * progress)))
  ring.setAttribute('pathLength', '1')
  ring.setAttribute('stroke-dasharray', '1')
  ring.setAttribute('stroke-dashoffset', String(1 - progress))
  ring.setAttribute('opacity', String(laser.emphasisOpacity))
  svg.append(ring)
  section.append(svg)
}

/** The laser dot, the ring and the highlighter band on the box of a cued text span, with the shared motion values. */
function paintSpanPointers(section: HTMLElement, state: SceneState): void {
  if (!state.spanPointers?.length) return
  const bands: HTMLElement[] = []
  const value = (name: string) => parseFloat(token(section, name)) || 0
  const canvas = canvasSize(state.aspect)
  const sectionBounds = section.getBoundingClientRect()
  const documentRef = section.ownerDocument
  const svg = documentRef.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.classList.add('scene-code-pointer')
  svg.setAttribute('viewBox', `0 0 ${canvas.width} ${canvas.height}`)
  svg.setAttribute('aria-hidden', 'true')
  for (const pointer of state.spanPointers) {
    const target = findSpan(section, pointer.spanId)
    if (!target) continue
    const bounds = target.getBoundingClientRect()
    const box = { x: bounds.x - sectionBounds.x, y: bounds.y - sectionBounds.y, width: bounds.width, height: bounds.height }
    if (pointer.type === 'highlight') {
      const band = documentRef.createElement('span')
      band.className = 'scene-code-highlight'
      band.dataset.spanId = pointer.spanId
      band.setAttribute('aria-hidden', 'true')
      Object.assign(band.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px`, opacity: String(pointer.opacity),
        clipPath: `inset(0 ${(1 - eased(pointer.progress, token(section, '--at-ease-enter'))) * 100}% 0 0)` })
      bands.push(band)
    } else if (pointer.type === 'laser') {
      for (const [className, radius] of [['scene-code-laser-halo', value('--at-laser-size')], ['scene-code-laser', value('--at-laser-size') / 2]] as const) {
        const dot = documentRef.createElementNS(svg.namespaceURI, 'circle')
        dot.setAttribute('class', className)
        dot.setAttribute('data-span-id', pointer.spanId)
        dot.setAttribute('cx', String(box.x + box.width / 2))
        dot.setAttribute('cy', String(box.y + box.height / 2))
        dot.setAttribute('r', String(radius))
        dot.setAttribute('opacity', String(pointer.opacity))
        svg.append(dot)
      }
    } else {
      const geometry = emphasisRingGeometry([box.x / canvas.width, box.y / canvas.height, box.width / canvas.width, box.height / canvas.height],
        canvas, { x: 0, y: 0, ...canvas }, value('--at-emphasis-size'), value('--at-emphasis-clearance'), value('--at-stroke'))
      const progress = eased(pointer.progress, token(section, '--at-ease-enter'))
      const ring = documentRef.createElementNS(svg.namespaceURI, 'ellipse')
      ring.setAttribute('class', 'scene-code-emphasis')
      ring.setAttribute('data-span-id', pointer.spanId)
      ring.setAttribute('cx', String(geometry.x))
      ring.setAttribute('cy', String(geometry.y))
      ring.setAttribute('rx', String(geometry.width / 2 * (0.9 + 0.1 * progress)))
      ring.setAttribute('ry', String(geometry.height / 2 * (0.9 + 0.1 * progress)))
      ring.setAttribute('pathLength', '1')
      ring.setAttribute('stroke-dasharray', '1')
      ring.setAttribute('stroke-dashoffset', String(1 - progress))
      ring.setAttribute('opacity', String(pointer.opacity))
      svg.append(ring)
    }
  }
  // The band goes under the dot and the ring.
  section.append(...bands)
  if (svg.childElementCount) section.append(svg)
}

function fitTitle(section: HTMLElement): void {
  const title = section.querySelector<HTMLElement>('.scene-title')
  if (!title) return
  title.style.fontSize = ''
  const styles = () => section.ownerDocument.defaultView!.getComputedStyle(title)
  const fits = () => {
    const style = styles()
    const size = parseFloat(style.fontSize)
    const leading = parseFloat(style.lineHeight)
    const lineHeight = leading < 5 ? leading * size : leading
    return title.offsetHeight <= lineHeight * 2 + 1 && title.scrollWidth <= title.clientWidth + 1
  }
  const original = parseFloat(styles().fontSize)
  const steps = ['--at-text-title', '--at-text-statement', '--at-text-quote', '--at-text-bullet']
    .map(name => ({ name, size: parseFloat(token(section, name)) })).filter(step => step.size > 0 && step.size < original).sort((a, b) => b.size - a.size)
  for (const step of steps) {
    if (fits()) break
    title.style.fontSize = `var(${step.name})`
  }
  section.dataset.titleOverflow = String(!fits())
}

function layoutScene(section: HTMLElement): void {
  if (section.dataset.layout === 'SourcePage') { layoutSourcePage(section); return }
  const value = (name: string) => parseFloat(token(section, name)) || 0
  const canvas = canvasSize(section.dataset.aspect as Aspect)
  const safeWidth = canvas.width - value('--at-safe-x') * 2
  const safeHeight = canvas.height - value('--at-safe-y') * 2
  const portrait = section.dataset.aspect === 'portrait'
  const frame = section.querySelector<HTMLElement>('.scene-media')
  const columns = columnWidths(safeWidth, value('--at-gap-column'), Boolean(frame), section.dataset.layout)
  if (!portrait) section.style.gridTemplateColumns = frame ? section.dataset.layout === 'Picture and text' ? `${columns.media}px ${columns.text}px` : `${columns.text}px ${columns.media}px` : `${columns.text}px`
  fitTitle(section)
  section.dataset.numberOverflow = String(Array.from(section.querySelectorAll<HTMLElement>('.scene-number, .scene-number-row-value'))
    .some(figure => figure.scrollWidth > figure.clientWidth + 1))
  layoutCode(section, safeHeight, value)
  layoutPictureTiles(section, safeWidth, safeHeight, value)
  const image = frame?.querySelector('img')
  if (!frame || !image) return
  if (section.dataset.layout === 'Full picture') {
    frame.style.width = `${canvas.width}px`
    frame.style.height = `${canvas.height}px`
    const box = frame.querySelector<HTMLElement>('.scene-image-box')!
    box.style.width = `${canvas.width}px`
    box.style.height = `${canvas.height}px`
    return
  }
  const natural = imageSizes.get(image.src)
  if (!natural) return
  const stackedPicture = !portrait && section.dataset.layout === 'Picture with caption'
  const caption = section.querySelector<HTMLElement>(':scope > .scene-picture-caption')
  const reservedCopy = stackedPicture
    ? (section.querySelector<HTMLElement>('.scene-copy')?.getBoundingClientRect().height ?? 0)
      + (caption ? caption.getBoundingClientRect().height + value('--at-gap-item') : 0)
    : 0
  const availableHeight = portrait ? safeHeight - copyHeight(section) - value('--at-gap-column') : safeHeight - reservedCopy
  const maxWidth = portrait || section.dataset.layout === 'Picture with caption' ? safeWidth : columns.media || safeWidth
  const credit = frame.querySelector<HTMLElement>('.scene-credit')
  const box = frame.querySelector<HTMLElement>('.scene-image-box')!
  frame.style.width = `${maxWidth}px`
  for (let pass = 0; pass < 3; pass++) {
    const border = parseFloat(section.ownerDocument.defaultView!.getComputedStyle(frame).borderLeftWidth) || 0
    const creditHeight = stackedPicture ? credit?.getBoundingClientRect().height ?? 0 : credit?.offsetHeight ?? 0
    const fitted = fitImage(natural, { x: 0, y: 0, width: maxWidth - border * 2, height: Math.max(0, availableHeight - creditHeight - border * 2) })
    frame.style.width = `${fitted.width + border * 2}px`
    box.style.width = `${fitted.width}px`
    box.style.height = `${fitted.height}px`
  }
}

function layoutCode(section: HTMLElement, safeHeight: number, value: (name: string) => number): void {
  const card = section.querySelector<HTMLElement>('.scene-code-card')
  if (!card) return
  const code = Array.from(section.querySelectorAll('.scene-code-text'), line => line.textContent).join('\n')
  const lines = section.querySelector<HTMLElement>('.scene-code-lines')!
  const result = fitCodeListing(code, section.dataset.aspect as Aspect, value('--at-text-code'), value('--at-text-code-min'), size => {
    card.style.fontSize = `${size}px`
    return copyHeight(section) <= safeHeight && lines.scrollWidth <= lines.clientWidth
  })
  card.style.fontSize = `${result.fontSize}px`
  section.dataset.codeOverflow = String(result.overflow)
}

function layoutPictureTiles(section: HTMLElement, safeWidth: number, safeHeight: number, value: (name: string) => number): void {
  const layout = section.dataset.layout
  if (layout !== 'Two pictures' && layout !== 'Picture grid') return
  const items = Array.from(section.querySelectorAll<HTMLElement>('.scene-picture-item'))
  if (!items.length) return
  const portrait = section.dataset.aspect === 'portrait'
  const columns = portrait ? 1 : layout === 'Two pictures' ? 2 : items.length === 4 ? 2 : 3
  const rows = portrait && layout === 'Picture grid' ? 3 : Math.ceil(items.length / columns)
  const content = section.querySelector<HTMLElement>('.scene-layout')!
  const sizingLabels = Array.from(content.querySelectorAll<HTMLElement>('.scene-grid-size-label'))
  const heading = section.querySelector<HTMLElement>('.scene-heading')
  const headingHeight = heading?.getBoundingClientRect().height ?? 0
  const titleGap = headingHeight ? value('--at-gap-title') : 0
  const columnGap = value('--at-gap-item')
  const rowGap = value('--at-gap-item')
  const cellWidth = (safeWidth - (columns - 1) * columnGap) / columns
  const measureLabels = () => Array.from({ length: rows }, (_, row) => sizingLabels.length
    ? Math.max(0, ...sizingLabels.map(label => label.getBoundingClientRect().height))
    : Math.max(0, ...items.slice(row * columns, (row + 1) * columns).map(item =>
      Array.from(item.querySelectorAll<HTMLElement>('figcaption, .scene-picture-credit')).reduce((height, label) => height + label.getBoundingClientRect().height, 0))))
  for (const label of sizingLabels) label.style.width = `${cellWidth}px`
  let labels = measureLabels()
  for (let pass = 0; pass < 3; pass++) {
    const availableHeight = Math.max(0, safeHeight - headingHeight - titleGap - (rows - 1) * rowGap - labels.reduce((sum, height) => sum + height, 0))
    const square = Math.max(0, Math.min(cellWidth, availableHeight / rows))
    content.style.gridTemplateColumns = `repeat(${columns}, ${square}px)`
    for (const label of sizingLabels) label.style.width = `${square}px`
    for (const item of items) {
      item.style.width = `${square}px`
      item.style.justifySelf = 'center'
      const image = item.querySelector<HTMLElement>('img')
      const frameStyle = section.ownerDocument.defaultView!.getComputedStyle(item)
      const borderHeight = (parseFloat(frameStyle.borderTopWidth) || 0) + (parseFloat(frameStyle.borderBottomWidth) || 0)
      if (image) image.style.height = `${Math.max(0, square - borderHeight)}px`
    }
    labels = measureLabels()
  }
}

function copyHeight(section: HTMLElement): number {
  const title = section.querySelector<HTMLElement>('.scene-title')
  const kicker = section.querySelector<HTMLElement>('.scene-kicker')
  const list = section.querySelector<HTMLElement>('.scene-copy > .scene-bullets')!
  const layout = section.querySelector<HTMLElement>('.scene-layout')
  const titleHeight = title?.offsetHeight ?? 0
  const headingHeight = titleHeight + (kicker ? kicker.offsetHeight + parseFloat(token(section, '--at-gap-bullet')) : 0)
  const contentHeight = list.offsetHeight + (layout?.offsetHeight ?? 0)
  const caption = section.querySelector<HTMLElement>(':scope > .scene-picture-caption')
  const captionHeight = caption ? caption.offsetHeight + parseFloat(token(section, '--at-gap-item')) : 0
  const hasFollowingContent = contentHeight > 0 || Boolean(section.querySelector('.scene-media, .scene-picture-caption'))
  const titleGap = headingHeight && hasFollowingContent ? parseFloat(token(section, '--at-gap-title')) : 0
  return headingHeight + titleGap + contentHeight + captionHeight
}

/** Browser adapter around the pure splitter; every candidate is measured at its final font size. */
export async function paginateDeck(deck: Deck, aspect: Aspect, host: HTMLElement): Promise<Deck> {
  const slides: DeckSlide[] = []
  try {
    for (const slide of deck.slides) {
      try {
        const candidate = { ...deck, slides: [slide] }
        const initial = renderDeckPage(candidate, 0, { aspect }, host.ownerDocument)
        host.replaceChildren(initial)
        await prepareScene(initial)
        if (initial.dataset.titleOverflow === 'true') {
          slides.push({ ...slide, overflow: [...slide.overflow ?? [], `Title cannot fit two lines at the minimum token size: ${slide.title}`] })
          continue
        }
        const maxHeight = canvasSize(aspect).height - parseFloat(token(initial, '--at-safe-y')) * 2
        const measure = (page: DeckSlide) => {
          const section = renderDeckPage({ ...candidate, slides: [page] }, 0, { aspect }, host.ownerDocument)
          host.replaceChildren(section)
          layoutScene(section)
          if (section.dataset.codeOverflow === 'true') return Infinity
          if (section.dataset.numberOverflow === 'true') return Infinity
          if (section.dataset.titleOverflow === 'true' && isDeckSlideTitleDrawn(page)) return Infinity
          const frame = section.querySelector<HTMLElement>('.scene-media')
          const credit = section.querySelector<HTMLElement>('.scene-credit')
          const textHeight = copyHeight(section)
          if (frame && aspect === 'landscape') return Math.max(textHeight, frame.offsetHeight)
          return textHeight + (frame ? parseFloat(token(section, '--at-gap-column')) + (credit?.offsetHeight ?? 0) + 1 : 0)
        }
        slides.push(...splitOverflow(slide, measure, maxHeight, { aspect, bulletLimit: deck.style.bulletLimit }))
      } catch (cause) {
        slides.push({ ...slide, overflow: [...slide.overflow ?? [], `${slide.title}: ${cause instanceof Error ? cause.message : String(cause)}`] })
      }
    }
  } finally { host.replaceChildren() }
  return { ...deck, slides }
}

function token(section: HTMLElement, name: string): string {
  return section.ownerDocument.defaultView!.getComputedStyle(section).getPropertyValue(name).trim()
}

function appendCitations(node: HTMLElement, indices: string[], citations: DeckSlide['citations'] = []): void {
  for (const index of indices) {
    const marker = node.ownerDocument.createElement('sup')
    marker.className = 'scene-citation'
    marker.textContent = `[${index}]`
    marker.title = citations.find(citation => citation.marker === index)?.label ?? index
    const joiner = node.ownerDocument.createElement('span')
    joiner.setAttribute('aria-hidden', 'true')
    joiner.textContent = '\u2060'
    node.append(joiner, marker)
  }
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
