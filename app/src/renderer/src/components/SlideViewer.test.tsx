// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DeckSlide, ThemeValues } from '../../../shared/deck'
import { SlideViewer } from './SlideViewer'
import { renderWithTooltipProvider } from './test-utils'

const originalDecode = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'decode')
const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  if (originalDecode) Object.defineProperty(HTMLImageElement.prototype, 'decode', originalDecode)
  else Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
  if (originalFonts) Object.defineProperty(document, 'fonts', originalFonts)
  else Reflect.deleteProperty(document, 'fonts')
})

const theme: ThemeValues = { id: 'test', tokens: {} }
const pages: DeckSlide[] = [
  { layout: 'Statement', title: 'First slide', statement: 'First idea', bullets: [], citations: [], notes: '' },
  { layout: 'Statement', title: 'Second slide', statement: 'Second idea', bullets: [], citations: [], notes: '' },
]

describe('SlideViewer', () => {
  it('lays a landscape strip out as a column that stacks to a row, without stretching thumbnails', () => {
    renderWithTooltipProvider(<SlideViewer title="Research" artifactId="artifact-1" pages={pages} theme={theme} format="landscape" page={0} onPageChange={vi.fn()} onOpenCitation={vi.fn()} />)
    const strip = screen.getByRole('listbox', { name: 'Pages' })
    for (const name of ['flex-col', 'items-start', 'max-panel-stack:flex-row']) expect(strip.classList.contains(name)).toBe(true)
  })

  it('scales thumbnails with a numeric transform', () => {
    renderWithTooltipProvider(<SlideViewer title="Research" artifactId="artifact-1" pages={pages} theme={theme} format="landscape" page={0} onPageChange={vi.fn()} onOpenCitation={vi.fn()} />)
    const option = screen.getAllByRole('option')[0]
    const hosts = Array.from(option.querySelectorAll<HTMLElement>('div[style*="transform"]'))
    expect(hosts.length).toBeGreaterThan(0)
    for (const host of hosts) {
      expect(host.style.transform).toMatch(/^scale\(-?[\d.]+\)$/)
      expect(host.getAttribute('style')).not.toContain('calc(')
      expect(host.getAttribute('style')).not.toContain('var(')
    }
  })

  it('scrolls the strip only on its main axis', () => {
    const { unmount } = renderWithTooltipProvider(<SlideViewer title="Research" artifactId="artifact-1" pages={pages} theme={theme} format="landscape" page={0} onPageChange={vi.fn()} onOpenCitation={vi.fn()} />)
    let strip = screen.getByRole('listbox', { name: 'Pages' })
    for (const name of ['w-slide-strip', 'overflow-y-auto', 'overflow-x-hidden', 'max-panel-stack:overflow-x-auto', 'max-panel-stack:overflow-y-hidden']) expect(strip.classList.contains(name)).toBe(true)
    expect(strip.classList.contains('overflow-auto')).toBe(false)
    unmount()
    renderWithTooltipProvider(<SlideViewer title="Research" artifactId="artifact-1" pages={pages} theme={theme} format="portrait" page={0} onPageChange={vi.fn()} onOpenCitation={vi.fn()} />)
    strip = screen.getByRole('listbox', { name: 'Pages' })
    for (const name of ['overflow-x-auto', 'overflow-y-hidden']) expect(strip.classList.contains(name)).toBe(true)
  })

  it('keeps a portrait strip a row', () => {
    renderWithTooltipProvider(<SlideViewer title="Research" artifactId="artifact-1" pages={pages} theme={theme} format="portrait" page={0} onPageChange={vi.fn()} onOpenCitation={vi.fn()} />)
    const strip = screen.getByRole('listbox', { name: 'Pages' })
    expect(strip.classList.contains('flex-row')).toBe(true)
    expect(strip.classList.contains('flex-col')).toBe(false)
  })

  it('has no doubled fine-hover variants in the source', () => {
    for (const file of ['SlideViewer.tsx', 'ZoomField.tsx']) {
      expect(readFileSync(join(__dirname, file), 'utf-8')).not.toContain('fine-hover:fine-hover:')
    }
  })

  it('navigates with page controls and arrow keys, announcing the current slide', () => {
    const onPageChange = vi.fn()
    renderWithTooltipProvider(<SlideViewer title="Research" artifactId="artifact-1" pages={pages} theme={theme} format="landscape" page={0} onPageChange={onPageChange} onOpenCitation={vi.fn()} />)

    const viewer = screen.getByRole('region', { name: 'Slides: Research' })
    expect(screen.getByRole('group', { name: 'Slide 1 of 2: First slide' })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Next slide' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.keyDown(viewer, { key: 'ArrowRight' })
    expect(onPageChange).toHaveBeenCalledWith(1)
  })

  it('opens its citation and the reason for a source figure', async () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const width = this.getAttribute('data-area') === 'slide-viewer' ? 960 : 800
      const height = this.getAttribute('data-area') === 'slide-viewer' ? 640 : 450
      return { x: 0, y: 0, left: 0, top: 0, right: width, bottom: height, width, height, toJSON: () => ({}) }
    })
    Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: vi.fn().mockResolvedValue(undefined) })
    Object.defineProperty(document, 'fonts', { configurable: true, value: { load: vi.fn().mockResolvedValue([]), ready: Promise.resolve() } })
    const citation = { sourceId: 'source-1', passage: { page: 4, text: 'A supporting passage' }, quote: 'The quoted passage' }
    const figurePage: DeckSlide = {
      layout: 'Bullets', title: 'Evidence', bullets: [{ id: 'point', text: 'A finding', citationMarkers: ['1'], subBullets: [] }],
      citations: [{ marker: '1', sourceId: 'source-1', label: 'Study', citation }],
      picture: { kind: 'source-figure', src: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/%3E', alt: 'Chart', credit: 'Study, figure 2', reason: 'It shows the measured change.' }, notes: '',
    }
    const onOpenCitation = vi.fn()
    const user = userEvent.setup()
    renderWithTooltipProvider(<SlideViewer title="Research" artifactId="figure-deck" pages={[figurePage]} theme={theme} format="landscape" page={0} onPageChange={vi.fn()} onOpenCitation={onOpenCitation} />)

    const chip = await screen.findByRole('button', { name: 'Citation 1: Study, p. 4' })
    await user.hover(chip)
    expect(await screen.findByText('The quoted passage')).toBeTruthy()
    await user.unhover(chip)
    await waitFor(() => expect(screen.queryByText('The quoted passage')).toBeNull())
    chip.focus()
    fireEvent.focus(chip)
    expect(await screen.findByText('The quoted passage')).toBeTruthy()
    fireEvent.click(chip)
    expect(onOpenCitation).toHaveBeenCalledWith(expect.objectContaining({ quote: 'The quoted passage', sourceTitle: 'Study' }))

    fireEvent.click(screen.getByRole('button', { name: 'Why this figure?' }))
    expect(await screen.findByText('It shows the measured change.')).toBeTruthy()
    expect(screen.getAllByText('Study, figure 2').length).toBeGreaterThan(1)
  })
})
