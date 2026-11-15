// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { within } from '@testing-library/react'
import type { Deck } from '../../../shared/deck'
import { renderDeckPage, renderSceneState, renderSourceDeckPage } from './renderer'
import { createTimeline } from './timeline'

afterEach(() => document.body.replaceChildren())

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
