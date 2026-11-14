import type { Deck, DeckSlide } from '../../../shared/deck'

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
    { layout: 'Recap', title: 'Key points', notes: '', citations: [], bullets: [bullet('recap-1', 'Start with one idea.'), bullet('recap-2', 'Use a clear title.'), bullet('recap-3', 'Keep text readable.'), bullet('recap-4', 'Give evidence room.')] },
    { layout: 'Sources', title: 'Sources', notes: '', citations: [], bullets: [bullet('source-1', 'Citadex fixture, 2026. Scene renderer examples.'), bullet('source-2', 'Artifact theme and Scene specifications.')] },
    { layout: 'Closing', title: 'Take this with you', takeaway: 'Keep the evidence close to the idea.', notebookName: 'Citadex notebook', notes: '', citations: [], bullets: [] },
  ]
  return { id: 'scene-fixture', title: 'From Sources to insight', theme: { id: 'paper', tokens: {} }, style: {}, slides }
}
