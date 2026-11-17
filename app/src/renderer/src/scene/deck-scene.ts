import type { DeckPicture, DeckSlide } from '../../../shared/deck'
import type { Slide } from './timeline'

/** The Scene for one deck page: the layout the renderer draws, with every part visible at time 0. */
export function deckScene(slide: DeckSlide, index: number): Slide {
  let layout = slide.layout ?? (slide.kind === 'title' ? 'Title' : slide.kind === 'recap' ? 'Recap' : slide.kind === 'Sources' ? 'Sources' : 'Bullets')
  let layoutSlide: DeckSlide = slide
  if (layout === 'Full picture' && slide.picture?.kind === 'source-figure') {
    layout = 'Picture with caption'
    layoutSlide = { ...slide, layout, picture: slide.picture, caption: slide.picture.credit } as DeckSlide
  } else if (layout === 'Picture grid' && (slide as DeckSlide & { pictures?: Array<{ picture: DeckPicture; label: string }> }).pictures?.some(item => item.picture.kind === 'source-figure')) {
    const pictures = (slide as DeckSlide & { pictures: Array<{ picture: DeckPicture; label: string }> }).pictures
    const figure = pictures.find((item): item is { picture: Extract<DeckPicture, { kind: 'source-figure' }>; label: string } => item.picture.kind === 'source-figure')!.picture
    layout = 'Picture with caption'
    layoutSlide = { ...slide, layout, picture: figure, caption: figure.credit } as DeckSlide
  }
  const mappedBullets = layout === 'Agenda' || layout === 'Two columns' ? []
    : layout === 'Recap' || layout === 'Sources' || layout === 'Bullets' || layout === 'Text and picture' || layout === 'Picture and text' ? slide.bullets : []
  return {
    id: `page-${index}`, title: slide.title, kicker: slide.kicker, enterAt: 0, cues: [], citations: slide.citations, layoutData: layoutSlide,
    bullets: mappedBullets.map(bullet => ({ ...bullet, at: 0 })),
    ...(layoutSlide.picture?.kind === 'source-figure' ? { figure: layoutSlide.picture } : {}),
    ...(layoutSlide.picture?.kind === 'illustration' ? { illustration: layoutSlide.picture } : {}),
  }
}
