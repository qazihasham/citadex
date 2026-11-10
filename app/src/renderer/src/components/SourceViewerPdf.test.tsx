// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { SourceViewer } from './SourceViewer'
import { renderWithTooltipProvider } from './test-utils'

const pdf = vi.hoisted(() => ({
  getDocument: vi.fn(),
  renderPage: vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() })),
  textLayer: vi.fn(),
}))

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: pdf.getDocument,
  TextLayer: class {
    textDivs: HTMLElement[] = []
    textContentItemsStr: string[] = []
    constructor(options: unknown) { pdf.textLayer(options) }
    render() { return Promise.resolve() }
    cancel() {}
  },
}))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

test('renders the requested PDF page at viewport size with a device pixel ratio backing canvas', async () => {
  vi.stubGlobal('devicePixelRatio', 2)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1248)
  const context = {} as CanvasRenderingContext2D
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context)
  const getPage = vi.fn(async () => ({
    getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale, scale, userUnit: 1 }),
    render: pdf.renderPage,
    getTextContent: async () => ({ items: [], styles: {} }),
    cleanup: vi.fn(),
  }))
  pdf.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 2, getPage }), destroy: vi.fn() })

  renderWithTooltipProvider(<SourceViewer title="Sensor survey" kind="pdf" file="citadex-media://sources/survey.pdf" page={2} onBack={() => {}} />)

  const requestedPage = await screen.findByRole('article', { name: 'Page 2' })
  await waitFor(() => expect(requestedPage.querySelector('canvas')?.width).toBe(2400))
  const canvas = requestedPage.querySelector('canvas')!
  expect(canvas.height).toBe(3200)
  expect(canvas.style.width).toBe('1200px')
  expect(canvas.style.height).toBe('1600px')
  expect(getPage).toHaveBeenCalledWith(2)
  expect(pdf.renderPage).toHaveBeenCalledWith(expect.objectContaining({
    canvas,
    canvasContext: context,
    viewport: expect.objectContaining({ width: 1200, height: 1600 }),
    transform: [2, 0, 0, 2, 0, 0],
    background: 'white',
  }))
  await waitFor(() => expect(pdf.textLayer).toHaveBeenCalledWith(expect.objectContaining({
    viewport: expect.objectContaining({ width: 1200, height: 1600, scale: 2 }),
  })))
  const textLayer = requestedPage.querySelector<HTMLElement>('.pdf-text-layer')!
  expect(textLayer.style.width).toBe('1200px')
  expect(textLayer.style.height).toBe('1600px')
  expect(textLayer.style.getPropertyValue('--total-scale-factor')).toBe('2')
})

test('opens at fit width, accepts typed real-size zoom, and steps with Ctrl plus', async () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1248)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D)
  const scales: number[] = []
  const getPage = vi.fn(async () => ({
    getViewport: ({ scale }: { scale: number }) => { scales.push(scale); return { width: 600 * scale, height: 800 * scale, scale, userUnit: 1 } },
    render: pdf.renderPage,
    getTextContent: async () => ({ items: [], styles: {} }),
    cleanup: vi.fn(),
  }))
  pdf.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 1, getPage }), destroy: vi.fn() })
  const user = userEvent.setup()

  renderWithTooltipProvider(<SourceViewer title="Sensor survey" kind="pdf" file="citadex-media://sources/survey.pdf" onBack={() => {}} />)

  const field = await screen.findByRole('textbox', { name: 'Zoom level' })
  await waitFor(() => expect((field as HTMLInputElement).value).toBe('150%'))
  await waitFor(() => expect(scales).toContain(2))
  await user.click(field)
  await user.clear(field)
  await user.type(field, '100')
  await user.keyboard('{Enter}')
  await waitFor(() => expect(scales.some(scale => Math.abs(scale - 96 / 72) < Number.EPSILON * 4)).toBe(true))

  fireEvent.keyDown(screen.getByLabelText('PDF pages'), { key: '+', ctrlKey: true })
  await waitFor(() => expect((field as HTMLInputElement).value).toBe('125%'))
  await waitFor(() => expect(scales.some(scale => Math.abs(scale - 96 / 72 * 1.25) < Number.EPSILON * 4)).toBe(true))
})
