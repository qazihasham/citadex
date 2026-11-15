// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { within } from '@testing-library/react'
import type { Deck } from '../../../shared/deck'
import { renderDeckPage, renderSceneState, renderSourceDeckPage } from './renderer'
import { createTimeline } from './timeline'

afterEach(() => document.body.replaceChildren())

const structuredBase = { title: 'Evidence', notes: '', bullets: [], citations: [{ marker: '1', sourceId: 'a', label: 'First paper' }, { marker: '2', sourceId: 'b', label: 'Second paper' }] }
const structuredSlides: Deck['slides'] = [
  { ...structuredBase, layout: 'Two columns', columns: [{ heading: 'Methods', bullets: ['Squared error', 'Held data'] }, { heading: 'Results', bullets: ['15 percent', 'Seven days'] }], fieldCitationMarkers: { 'columns.0.bullets.0': ['1'], 'columns.1.bullets.0': ['2'] } },
  { ...structuredBase, layout: 'Comparison', sides: [{ heading: 'First', points: ['First result'] }, { heading: 'Second', points: ['Second result'] }], fieldCitationMarkers: { 'sides.0.points.0': ['1'], 'sides.1.points.0': ['2'] } },
  { ...structuredBase, layout: 'Cards', cards: [{ heading: 'Rate', text: '15 percent' }, { heading: 'Trial', text: 'Seven days' }], fieldCitationMarkers: { 'cards.0.text': ['1'], 'cards.1.text': ['2'] } },
  { ...structuredBase, layout: 'Number row', numbers: [{ value: '15%', label: 'Rate' }, { value: '7', label: 'Days' }], fieldCitationMarkers: { 'numbers.0.value': ['1'], 'numbers.1.value': ['2'] } },
  { ...structuredBase, layout: 'Timeline', points: [{ date: '2024', text: 'First trial' }, { date: '2025', text: 'Second trial' }], fieldCitationMarkers: { 'points.0.text': ['1'], 'points.1.text': ['2'] } },
  { ...structuredBase, layout: 'Big number', figure: '15%', label: 'Rate', context: 'Measured over seven days', fieldCitationMarkers: { figure: ['1'], context: ['2'] } },
  { ...structuredBase, layout: 'Cause and effect', cause: 'Squared error', effects: ['First result', 'Second result'], fieldCitationMarkers: { cause: ['1'], 'effects.0': ['2'] } },
  { ...structuredBase, layout: 'Steps', steps: ['Train', 'Evaluate'], fieldCitationMarkers: { 'steps.0': ['1'], 'steps.1': ['2'] } },
  { ...structuredBase, layout: 'Pros and cons', pros: ['Faster'], cons: ['More expensive'], fieldCitationMarkers: { 'pros.0': ['1'], 'cons.0': ['2'] } },
]

it.each(['Bullets', 'Cards'] as const)('binds a %s citation to the preceding word without changing its marker label', layout => {
  const common = { title: 'Evidence', notes: '', citations: [{ marker: '1', sourceId: 'source', label: 'Study' }] }
  const slide: Deck['slides'][number] = layout === 'Bullets' ? { ...common, layout, bullets: [{ id: 'fact', text: 'Training used early stopping.', citationMarkers: ['1'], subBullets: [] }] }
    : { ...common, layout, bullets: [], cards: [{ heading: 'Training', text: 'Training used early stopping.' }], fieldCitationMarkers: { 'cards.0.text': ['1'] } }
  const page = renderDeckPage({ ...deck, slides: [slide] }, 0, { aspect: 'portrait' })
  document.body.append(page)
  const marker = within(page).getByText('[1]')
  expect(marker.previousSibling?.textContent).toBe('\u2060')
  expect(marker.previousSibling?.previousSibling?.textContent).toBe('Training used early stopping.')
  expect(getComputedStyle(marker).whiteSpace).toBe('nowrap')
  expect(marker.getAttribute('title')).toBe('Study')
})

it.each(structuredSlides)('places each $layout citation after its own field', slide => {
  const page = renderDeckPage({ ...deck, slides: [slide] }, 0, { aspect: 'landscape' })
  const markers = page.querySelectorAll('.scene-layout .scene-citation')
  expect([...markers].map(marker => marker.textContent)).toEqual(['[1]', '[2]'])
  expect(markers[0].getAttribute('title')).toBe('First paper')
  for (const [path, indices] of Object.entries(slide.fieldCitationMarkers!)) {
    const text = path.split('.').reduce<unknown>((value, key) => (value as Record<string, unknown>)[key], slide)
    const marker = [...markers].find(marker => marker.textContent === `[${indices[0]}]`)!
    expect(marker.previousSibling?.previousSibling?.textContent).toBe(text)
  }
})

const deck: Deck = {
  id: 'fixture', title: 'A deck', theme: { id: 'user-theme', tokens: { 'at-paper': 'peachpuff' } }, style: {},
  slides: [{ kind: 'content', title: 'Evidence', notes: 'Speaker notes are not slide text',
    bullets: [{ id: 'stable-span', text: 'One finding', citationMarkers: ['1'], subBullets: [{ id: 'detail-span', text: 'A detail' }] }],
    citations: [{ marker: '1', sourceId: 'source', label: 'Author, 2026' }],
    picture: { kind: 'source-figure', src: 'figure.png', alt: 'Study figure', credit: 'Figure 3 · Author, 2026' },
  }],
}

it('renders user theme values, stable spans, citation markers and Source figure credit in a deck still', () => {
  const page = renderDeckPage(deck, 0, { aspect: 'portrait' })
  document.body.append(page)
  const dom = within(page)
  expect(dom.getByRole('heading', { level: 2, name: 'Evidence' })).toBeTruthy()
  expect(dom.getByText('[1]')).toBeTruthy()
  expect(dom.getByRole('img').getAttribute('alt')).toBe('Figure 3 · Author, 2026')
  expect(dom.getByText('Figure 3 · Author, 2026')).toBeTruthy()
  expect(page.querySelector('[data-span-id="stable-span"]')).toBeTruthy()
  expect(page.querySelector('[data-span-id="detail-span"]')).toBeTruthy()
  expect(page.style.getPropertyValue('--at-paper')).toBe('peachpuff')
  expect(page.style.width).toBe('1080px')
  expect(page.style.height).toBe('1920px')
  expect(page.textContent).not.toContain('Speaker notes')
})

it('draws the supplied timeline state deterministically when seeking backwards', () => {
  const timeline = createTimeline({ slides: [{ id: 'timed', title: 'Timed scene', enterAt: 0, cues: [],
    bullets: [{ text: 'A finding', at: 0, strong: ['finding'], highlight: 'finding' }],
  }] }, [{ index: 0, startSeconds: 0, endSeconds: 3 }], 'landscape', 'crossfade')
  const host = document.createElement('div')
  document.body.append(host)
  renderSceneState(host, timeline.stateAt(0), { id: 'paper', tokens: {} })
  const beginning = host.innerHTML
  expect(host.querySelector('li')?.style.opacity).toBe('0')
  renderSceneState(host, timeline.stateAt(1), { id: 'paper', tokens: {} })
  expect(host.querySelector('li')?.style.opacity).toBe('1')
  expect(within(host).getByText('finding', { selector: 'strong' })).toBeTruthy()
  renderSceneState(host, timeline.stateAt(0), { id: 'paper', tokens: {} })
  expect(host.innerHTML).toBe(beginning)
})

it.each([
  ['16:9 source page fills the landscape canvas', 1920, 1080, 240, 270, 360, 108],
  ['4:3 source page is letterboxed in a 16:9 canvas', 1440, 1080, 600, 270, 360, 108],
] as const)('%s and maps every span cue to the displayed page box', (_name, width, height, expectedX, expectedY, expectedWidth, expectedHeight) => {
  const page = { image: 'page.png', width, height, text: 'Target', imageOnly: false,
    spans: [{ id: 'page-1-span-1', text: 'Target', box: { x: width === 1920 ? 240 : 360, y: 270, width: 360, height: 108 } }] }
  const scene = renderSourceDeckPage(page, { aspect: 'landscape', cues: [
    { type: 'laser', spanId: 'page-1-span-1' },
    { type: 'emphasis', spanId: 'page-1-span-1' },
    { type: 'highlight', spanId: 'page-1-span-1' },
  ] })
  document.body.append(scene)

  expect(scene.querySelector('img')?.getAttribute('src')).toBe('page.png')
  expect(scene.dataset.artifactTheme).toBe('source')
  expect(scene.querySelector('.scene-code-pointer[data-span-id="page-1-span-1"]')).toBeTruthy()
  expect(scene.querySelector('.scene-code-emphasis[data-span-id="page-1-span-1"]')).toBeTruthy()
  expect(scene.querySelector('.scene-code-highlight[data-span-id="page-1-span-1"]')).toBeTruthy()
  const highlight = scene.querySelector<HTMLElement>('.scene-code-highlight')!
  expect(highlight.style.left).toBe(`${expectedX}px`)
  expect(highlight.style.top).toBe(`${expectedY}px`)
  expect(highlight.style.width).toBe(`${expectedWidth}px`)
  expect(highlight.style.height).toBe(`${expectedHeight}px`)
  const laser = scene.querySelector('.scene-code-pointer circle.scene-code-laser')!
  expect(laser.getAttribute('cx')).toBe(String(expectedX + expectedWidth / 2))
  expect(laser.getAttribute('cy')).toBe(String(expectedY + expectedHeight / 2))
  expect(scene.querySelector('.scene-code-emphasis')?.getAttribute('cx')).toBe(String(expectedX + expectedWidth / 2))
})
