import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, extname, join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import type { SourceDeck, SourceDeckPage, SourceDeckTextSpan } from '../shared/deck'
import { convertPptxToPdf } from './libreoffice'

const pageWidth = 1920
const requireModule = createRequire(import.meta.url)

export interface ReadSourceDeckOptions {
  id: string
  title: string
  path: string
  workDir: string
  appDataDirectory: string
  convertPptxToPdf?: typeof convertPptxToPdf
  signal?: AbortSignal
}

type PositionedText = { text: string; x: number; y: number; width: number; height: number; fontSize: number; hasEOL: boolean }
// The bullets of a PowerPoint deck converted to PDF come out as separate glyphs: private-use symbols, dots, circles and squares.
const bulletGlyphPattern = /^(?:[\uE000-\uF8FF]|[•▪–●○◦■□‣◆◇➢➤])$/u
const leadingBulletGlyphPattern = /^(?:[\uE000-\uF8FF]|[•▪–●○◦■□‣◆◇➢➤])(?=\s)/u
const listMarkerPattern = /^(?:\d+|[ivxlcdm]+|[a-z])[.)]$/i

function groupText(items: PositionedText[], pageNumber: number): { spans: SourceDeckTextSpan[]; text: string } {
  const lines: PositionedText[][] = []
  for (const item of items.sort((left, right) => left.y - right.y || left.x - right.x)) {
    const line = lines.find(candidate => Math.abs(candidate[0].y - item.y) <= Math.max(2, item.height * 0.3))
    if (line) line.push(item)
    else lines.push([item])
  }
  lines.sort((left, right) => left[0].y - right[0].y)
  const spans: SourceDeckTextSpan[] = []
  const textLines: string[] = []
  for (const line of lines) {
    line.sort((left, right) => left.x - right.x)
    const phrases: PositionedText[][] = []
    for (let index = 0; index < line.length; index++) {
      const item = line[index]
      if (listMarkerPattern.test(item.text.trim()) && line[index + 1]) {
        phrases.push([item, line[index + 1]])
        index++
        continue
      }
      const phrase = phrases.at(-1)
      const previous = phrase?.at(-1)
      if (previous && item.x - (previous.x + previous.width) <= Math.max(item.fontSize, previous.fontSize) * 0.6) phrase!.push(item)
      else phrases.push([item])
    }
    const phraseTexts: string[] = []
    for (const phrase of phrases) {
      const first = phrase[0]
      const last = phrase.at(-1)!
      const value = phrase.map(item => item.text.trim()).filter(Boolean).join(' ')
      if (!value) continue
      phraseTexts.push(value)
      spans.push({ id: `page-${pageNumber}-span-${spans.length + 1}`, text: value, box: {
        x: first.x, y: Math.min(...phrase.map(item => item.y)),
        width: last.x + last.width - first.x, height: Math.max(...phrase.map(item => item.height)),
      } })
    }
    if (phraseTexts.length) textLines.push(phraseTexts.join(' '))
  }
  return { spans, text: textLines.join('\n') }
}

async function readPdf(path: string, workDir: string, signal?: AbortSignal): Promise<SourceDeckPage[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const data = new Uint8Array(await readFile(path))
  const standardFontDataUrl = `${join(dirname(requireModule.resolve('pdfjs-dist/package.json')), 'standard_fonts').replaceAll('\\', '/')}/`
  const loadingTask = pdfjs.getDocument({ data, standardFontDataUrl })
  const document = await loadingTask.promise
  try {
    const pages: SourceDeckPage[] = []
    const outputDirectory = workDir
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      if (signal?.aborted) throw Object.assign(new Error('Reading the deck was aborted'), { name: 'AbortError' })
      const page = await document.getPage(pageNumber)
      const sourceViewport = page.getViewport({ scale: 1 })
      const scale = pageWidth / sourceViewport.width
      const viewport = page.getViewport({ scale })
      const canvas = createCanvas(pageWidth, Math.ceil(viewport.height))
      const context = canvas.getContext('2d')
      await page.render({ canvas: canvas as never, canvasContext: context as never, viewport }).promise

      const content = await page.getTextContent()
      const positioned: PositionedText[] = []
      for (const item of content.items) {
        if (!('str' in item)) continue
        const rawText = item.str.trim()
        const text = bulletGlyphPattern.test(rawText) ? '' : rawText.replace(leadingBulletGlyphPattern, '').trim()
        if (!text) continue
        const transform = pdfjs.Util.transform(viewport.transform, item.transform)
        const fontSize = Math.hypot(transform[2], transform[3])
        const x = transform[4]
        const y = transform[5] - fontSize
        positioned.push({ text, x, y, width: item.width * scale, height: fontSize, fontSize, hasEOL: item.hasEOL })
      }
      const grouped = groupText(positioned, pageNumber)
      const image = join(outputDirectory, `page-${String(pageNumber).padStart(3, '0')}.png`)
      await writeFile(image, await canvas.encode('png'))
      pages.push({ image,
        width: pageWidth, height: Math.ceil(viewport.height), text: grouped.text, spans: grouped.spans, imageOnly: grouped.spans.length === 0 })
    }
    return pages
  } finally {
    await loadingTask.destroy()
  }
}

export async function readSourceDeck(options: ReadSourceDeckOptions): Promise<SourceDeck> {
  if (options.signal?.aborted) throw Object.assign(new Error('Reading the deck was aborted'), { name: 'AbortError' })
  const extension = extname(options.path).toLowerCase()
  let pdfPath = options.path
  if (extension === '.pptx') {
    pdfPath = await (options.convertPptxToPdf ?? convertPptxToPdf)(options.path, options.workDir, {
      appDataDirectory: options.appDataDirectory, signal: options.signal,
    })
  } else if (extension !== '.pdf') throw new Error('A deck Source must be a PDF or PPTX')
  await mkdir(options.workDir, { recursive: true })
  return { kind: 'source', id: options.id, title: options.title, pages: await readPdf(pdfPath, options.workDir, options.signal) }
}
