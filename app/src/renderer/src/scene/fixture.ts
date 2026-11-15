import type { Deck, DeckSlide, SlideLayout } from '../../../shared/deck'

export const themeSampleLayouts = ['Bullets', 'Statement', 'Big number', 'Text and picture'] as const satisfies readonly SlideLayout[]
export type ThemeSampleLayout = typeof themeSampleLayouts[number]

const emptySamplePicture = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/%3E'
const themeSampleSlides: Record<ThemeSampleLayout, DeckSlide> = {
  Bullets: {
    layout: 'Bullets', title: 'Keep evidence in view', notes: '', citations: [],
    bullets: [
      { id: 'evidence', text: 'Show the Source figure in full.', subBullets: [] },
      { id: 'credit', text: 'Keep the credit beside the evidence.', subBullets: [] },
      { id: 'clarity', text: 'Give each finding room to read.', subBullets: [] },
    ],
  },
  Statement: {
    layout: 'Statement', title: 'A central finding', statement: 'One idea can change the whole picture.', notes: '', citations: [], bullets: [],
  },
  'Big number': {
    layout: 'Big number', title: 'A measurable change', figure: '15%', label: 'Observed rate', context: 'Reported across the selected study.', notes: '', citations: [], bullets: [],
  },
  'Text and picture': {
    layout: 'Text and picture', title: 'Evidence beside the idea',
    bullets: [{ id: 'picture-text', text: 'A picture keeps its full proportions.', subBullets: [] }],
    picture: { kind: 'illustration', src: emptySamplePicture, alt: '' }, notes: '', citations: [],
  },
}

export function themeSampleSlide(layout: ThemeSampleLayout, pictureSrc?: string): DeckSlide {
  const slide = structuredClone(themeSampleSlides[layout])
  if (slide.layout === 'Text and picture' && pictureSrc) slide.picture = { kind: 'illustration', src: pictureSrc, alt: 'Sample Illustration' }
  return slide
}

/** Covers all M2 layouts in each theme and aspect ratio. */
export function fixtureDeck(paperShade: string, accent: string): Deck {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500"><rect width="800" height="500" fill="${paperShade}"/><g fill="none" stroke="${accent}" stroke-width="12"><circle cx="280" cy="250" r="120"/><circle cx="520" cy="250" r="120"/><path d="M340 250h120M400 190v120"/></g></svg>`
  const src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  const bullet = (id: string, text: string) => ({ id, text, subBullets: [] })
  const slides: DeckSlide[] = [
    { layout: 'Title', title: 'From Sources to insight', subtitle: 'One idea at a time', notebookName: 'Citadex notebook', notes: '', citations: [], bullets: [] },
    { layout: 'Agenda', title: 'Today’s path', sections: [{ number: 1, title: 'Gather evidence' }, { number: 2, title: 'Connect findings' }, { number: 3, title: 'Share the result' }, { number: 4, title: 'Review sources' }], notes: '', citations: [], bullets: [] },
    { layout: 'Section divider', title: 'Evidence', sectionNumber: 1, sectionTitle: 'Evidence shapes the story', notes: '', citations: [], bullets: [] },
    { layout: 'Bullets', title: 'Keep evidence in view', notes: '', citations: [], bullets: [{ ...bullet('evidence', 'Show the Source figure in full.'), citationMarkers: ['1'] }, bullet('credit', 'Keep the credit beside the evidence.')], picture: { kind: 'source-figure', src, alt: 'A fixture Source figure', credit: 'Figure 1 · Citadex fixture, 2026' } },
    { layout: 'Two columns', title: 'Bring ideas together', columns: [{ heading: 'Evidence', bullets: ['One clear finding', 'Its source stays visible'] }, { heading: 'Meaning', bullets: ['Explain the connection', 'Keep one idea in view'] }], notes: '', citations: [], bullets: [] },
    { layout: 'Statement', title: 'A central finding', statement: 'One idea can change the whole picture.', notes: '', citations: [], bullets: [] },
    { layout: 'Quote', title: 'In the Source’s words', quote: 'Clear evidence helps readers follow the idea.', credit: 'Citadex fixture, 2026 · Scene notes', notes: '', citations: [], bullets: [] },
    { layout: 'Definition', title: 'A useful term', term: 'Grounding', definition: 'Checking each claim against its cited passage.', notes: '', citations: [], bullets: [] },
    { layout: 'Question', title: 'A question to consider', question: 'Which finding best explains the result?', notes: '', citations: [], bullets: [] },
    { layout: 'Big number', title: 'A measurable change', figure: '15%', label: 'Observed rate', context: 'Reported across the selected study.', notes: '', citations: [], bullets: [] },
    { layout: 'Number row', title: 'Three useful measures', numbers: [{ value: '3', label: 'Sources' }, { value: '8', label: 'Studies' }, { value: '15%', label: 'Observed rate' }, { value: '40', label: 'Participants' }], notes: '', citations: [], bullets: [] },
    { layout: 'Text and picture', title: 'Evidence beside the idea', bullets: [bullet('picture-text-1', 'A Source figure keeps its full proportions.')], picture: { kind: 'source-figure', src, alt: 'A fixture Source figure', credit: 'Figure 2 · Citadex fixture, 2026' }, notes: '', citations: [] },
    { layout: 'Picture and text', title: 'Picture before explanation', bullets: [bullet('text-picture-1', 'Place the evidence before its explanation.')], picture: { kind: 'illustration', src, alt: 'A fixture Illustration' }, notes: '', citations: [] },
    { layout: 'Full picture', title: 'A concept fills the scene', picture: { kind: 'illustration', src, alt: 'A fixture Illustration' }, notes: '', citations: [], bullets: [] },
    { layout: 'Picture with caption', title: 'Keep the figure credit', caption: 'A concept picture', picture: { kind: 'source-figure', src, alt: 'A fixture Source figure', credit: 'Figure 3 · Citadex fixture, 2026' }, notes: '', citations: [], bullets: [] },
    { layout: 'Two pictures', title: 'Two concepts', pictures: [{ picture: { kind: 'illustration', src, alt: 'First concept' }, label: 'First view' }, { picture: { kind: 'illustration', src, alt: 'Second concept' }, label: 'Second view' }], notes: '', citations: [], bullets: [] },
    { layout: 'Picture grid', title: 'Related concepts', pictures: [{ picture: { kind: 'illustration', src, alt: 'First concept' }, label: 'First view' }, { picture: { kind: 'illustration', src, alt: 'Second concept' }, label: 'Second view' }, { picture: { kind: 'illustration', src, alt: 'Third concept' }, label: 'Third view' }, { picture: { kind: 'illustration', src, alt: 'Fourth concept' }, label: 'Fourth view' }], notes: '', citations: [], bullets: [] },
    { layout: 'Comparison', title: 'Compare the approaches', sides: [{ heading: 'Earlier', points: ['One matched point'] }, { heading: 'Later', points: ['One matched point'] }], notes: '', citations: [], bullets: [] },
    { layout: 'Pros and cons', title: 'Trade-offs', pros: ['Clear benefit'], cons: ['Known limitation'], notes: '', citations: [], bullets: [] },
    { layout: 'Steps', title: 'A short process', steps: ['Gather evidence', 'Compare results', 'Share findings'], notes: '', citations: [], bullets: [] },
    { layout: 'Timeline', title: 'Key events', points: [{ date: '2024', text: 'First event' }, { date: '2026', text: 'Next event' }, { date: '2027', text: 'Latest event' }], notes: '', citations: [], bullets: [] },
    { layout: 'Cards', title: 'Three useful ideas', cards: [{ heading: 'Evidence', text: 'Keep claims grounded.' }, { heading: 'Clarity', text: 'Make the idea clear.' }, { heading: 'Review', text: 'Check the result.' }], notes: '', citations: [], bullets: [] },
    { layout: 'Cause and effect', title: 'How evidence helps', cause: 'More evidence', effects: ['Clearer claims', 'Better decisions'], notes: '', citations: [], bullets: [] },
    { layout: 'Code', title: 'Count the matched lines', language: 'python',
      code: ['def count_matches(lines, term):', '    # Keep the Source order', '    total = 0', '    for line in lines:', '        if term in line:', '            total += 1', '    return total', '', '…', 'term = "evidence"', 'matches = count_matches(lines, term)', 'print(matches)'].join('\n'),
      lineNumbers: [10, 11, 12, 13, 14, 15, 16, 17, '…', 25, 26, 27], credit: 'Citadex fixture · 4',
      citations: [{ marker: '1', sourceId: 'fixture', label: 'Citadex fixture · 4' }], notes: '', bullets: [] },
    { layout: 'Recap', title: 'Key points', notes: '', citations: [], bullets: [bullet('recap-1', 'Start with one idea.'), bullet('recap-2', 'Use a clear title.'), bullet('recap-3', 'Keep text readable.'), bullet('recap-4', 'Give evidence room.')] },
    { layout: 'Sources', title: 'Sources', notes: '', citations: [], bullets: [bullet('source-1', 'Citadex fixture, 2026. Scene renderer examples.'), bullet('source-2', 'Artifact theme and Scene specifications.')] },
    { layout: 'Closing', title: 'Take this with you', takeaway: 'Keep the evidence close to the idea.', notebookName: 'Citadex notebook', notes: '', citations: [], bullets: [] },
  ]
  return { id: 'scene-fixture', title: 'From Sources to insight', theme: { id: 'paper', tokens: {} }, style: {}, slides }
}
