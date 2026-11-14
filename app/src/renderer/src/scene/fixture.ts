import type { Deck } from '../../../shared/deck'

/** Deliberately covers every slide kind, both picture kinds and sub-bullets. */
export function fixtureDeck(paperShade: string, accent: string): Deck {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500"><rect width="800" height="500" fill="${paperShade}"/><g fill="none" stroke="${accent}" stroke-width="12"><circle cx="280" cy="250" r="120"/><circle cx="520" cy="250" r="120"/><path d="M340 250h120M400 190v120"/></g></svg>`
  const src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  const bullet = (id: string, text: string) => ({ id, text, subBullets: [] })
  return {
    id: 'scene-fixture', title: 'From Sources to insight', theme: { id: 'paper', tokens: {} }, style: {},
    slides: [
      { kind: 'title', kicker: 'Citadex · Scene fixture', title: 'From Sources to insight', notes: 'A title page.', citations: [], bullets: [bullet('title-idea', 'One idea at a time.')] },
      { kind: 'content', title: 'Connect the ideas', notes: 'An Illustration carries no facts.', citations: [],
        picture: { kind: 'illustration', src, alt: 'Two connected circles, a concept sketch' },
        bullets: [bullet('connect', 'Bring related ideas together.'), { ...bullet('explain', 'Make the connection clear.'), subBullets: [{ id: 'explain-detail', text: 'Keep one level of detail.' }] }],
      },
      { kind: 'content', title: 'Keep evidence in view', notes: 'Source figures keep their credit.',
        picture: { kind: 'source-figure', src, alt: 'A fixture Source figure', credit: 'Figure 1 · Citadex fixture, 2026' },
        citations: [{ marker: '1', sourceId: 'fixture-source', label: 'Citadex fixture, 2026' }],
        bullets: [{ ...bullet('evidence', 'Show the Source figure in full.'), citationMarkers: ['1'] }, bullet('credit', 'Keep the credit beside the evidence.')],
      },
      { kind: 'recap', title: 'A calm reading rhythm', notes: 'Portrait continues on the next page.', citations: [],
        bullets: [bullet('recap-1', 'Start with one idea.'), bullet('recap-2', 'Use a clear title.'), bullet('recap-3', 'Keep text readable.'), bullet('recap-4', 'Give evidence room.'), bullet('recap-5', 'Continue when the page is full.')],
      },
      { kind: 'Sources', title: 'Sources', notes: 'Fixture only; no claims about external Sources.', citations: [],
        bullets: [bullet('source-1', 'Citadex fixture, 2026. Scene renderer examples.'), bullet('source-2', 'Artifact theme and Scene specifications.')],
      },
    ],
  }
}

