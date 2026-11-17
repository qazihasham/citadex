import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { readSourceDeck } from './source-deck'

const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })

function fixturePdf(pageContents = [
  'BT /F1 30 Tf 1 0 0 1 50 450 Tm (Deck title) Tj 1 0 0 1 50 400 Tm (First line) Tj ET',
  'q 0.2 0.4 0.8 rg 100 100 200 120 re f Q',
  'BT /F1 30 Tf 1 0 0 1 50 350 Tm (Last page text) Tj ET',
], symbolFont = false): Buffer {
  const stream = (value: string) => `<< /Length ${Buffer.byteLength(value)} >>\nstream\n${value}\nendstream`
  const pageReferences = pageContents.map((_, index) => 4 + index * 2)
  const encoding = symbolFont ? ' /Encoding << /Type /Encoding /Differences [65 /uniF0A7 66 /bullet 67 /uni25AA 68 /uni2013 73 /uni25CF 74 /uni25CB 75 /uni25A0 76 /uni25E6] >>' : ''
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica${encoding} >>`]
  objects[1] = `<< /Type /Pages /Kids [${pageReferences.map(reference => `${reference} 0 R`).join(' ')}] /Count ${pageContents.length} >>`
  for (const [index, content] of pageContents.entries()) {
    const pageReference = pageReferences[index]
    const contentReference = pageReference + 1
    const font = content.includes('/F1') ? ' /Font << /F1 3 0 R >>' : ''
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources <<${font} >> /Contents ${contentReference} 0 R >>`, stream(content))
  }
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n` })
  const xref = Buffer.byteLength(pdf)
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(pdf)
}

test('reads PDF pages as images with line spans in canvas coordinates and marks image-only pages', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-source-deck-'))
  directories.push(directory)
  const source = join(directory, 'deck.pdf')
  writeFileSync(source, fixturePdf())

  const deck = await readSourceDeck({ id: 'source-1', title: 'Research deck', path: source, workDir: directory, appDataDirectory: directory })

  expect(deck.kind).toBe('source')
  expect(deck.pages).toHaveLength(3)
  expect(deck.pages[0].image).toBe(join(directory, 'page-001.png'))
  expect(readFileSync(deck.pages[0].image).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  expect(deck.pages[0].width).toBe(1920)
  expect(deck.pages[0].height).toBe(1080)
  expect(deck.pages[0].text).toBe('Deck title\nFirst line')
  expect(deck.pages[0].spans.map(({ id, text }) => ({ id, text }))).toEqual([
    { id: 'page-1-span-1', text: 'Deck title' }, { id: 'page-1-span-2', text: 'First line' },
  ])
  expect(deck.pages[0].spans[0].box.x).toBeCloseTo(100)
  expect(deck.pages[0].spans[0].box.y).toBeCloseTo(120)
  expect(deck.pages[0].spans[0].box.width).toBeGreaterThan(150)
  expect(deck.pages[0].spans[0].box.height).toBeGreaterThan(50)
  expect(deck.pages[1].imageOnly).toBe(true)
  expect(deck.pages[1].spans).toEqual([])
  expect(deck.pages[1].text).toBe('')
  expect(deck.pages[2].text).toBe('Last page text')
})

test('converts a PPTX with the injected converter before reading the resulting PDF', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-source-deck-'))
  directories.push(directory)
  const pptx = join(directory, 'deck.pptx')
  const pdf = join(directory, 'deck.pdf')
  writeFileSync(pptx, 'fake deck')
  writeFileSync(pdf, fixturePdf())
  const convert = vi.fn(async () => pdf)

  const deck = await readSourceDeck({ id: 'source-2', title: 'Converted deck', path: pptx, workDir: directory, appDataDirectory: directory, convertPptxToPdf: convert })

  expect(convert).toHaveBeenCalledOnce()
  expect(deck.pages).toHaveLength(3)
  expect(deck.pages[0].text).toBe('Deck title\nFirst line')
})

test('keeps word gaps inside a phrase and splits a distant phrase on the same line', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-source-deck-'))
  directories.push(directory)
  const source = join(directory, 'phrases.pdf')
  writeFileSync(source, fixturePdf([
    'BT /F1 30 Tf 1 0 0 1 50 450 Tm (Alpha) Tj 1 0 0 1 120 450 Tm (Beta) Tj 1 0 0 1 240 450 Tm (Gamma) Tj ET',
  ]))

  const deck = await readSourceDeck({ id: 'phrases', title: 'Phrases', path: source, workDir: directory, appDataDirectory: directory })

  expect(deck.pages[0].spans.map(span => span.text)).toEqual(['Alpha Beta', 'Gamma'])
})

test('orders spans from top to bottom', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-source-deck-'))
  directories.push(directory)
  const source = join(directory, 'ordered.pdf')
  writeFileSync(source, fixturePdf([
    'BT /F1 30 Tf 1 0 0 1 50 100 Tm (Bottom) Tj 1 0 0 1 50 450 Tm (Top) Tj ET',
  ]))
  const options = { id: 'ordered', title: 'Order', path: source, workDir: directory, appDataDirectory: directory }

  const deck = await readSourceDeck(options)

  expect(deck.pages[0].spans.map(span => span.text)).toEqual(['Top', 'Bottom'])
})

test('keeps span ids stable across reads of the same file', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-source-deck-'))
  directories.push(directory)
  const source = join(directory, 'stable.pdf')
  writeFileSync(source, fixturePdf())
  const options = { id: 'stable', title: 'Stable', path: source, workDir: directory, appDataDirectory: directory }

  const first = await readSourceDeck(options)
  const second = await readSourceDeck(options)

  expect(second.pages.map(page => page.spans.map(span => span.id))).toEqual(first.pages.map(page => page.spans.map(span => span.id)))
})

test('marks an image-only page between text pages without assigning spans to it', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-source-deck-'))
  directories.push(directory)
  const source = join(directory, 'mixed.pdf')
  writeFileSync(source, fixturePdf())

  const deck = await readSourceDeck({ id: 'mixed', title: 'Mixed', path: source, workDir: directory, appDataDirectory: directory })

  expect(deck.pages.map(page => page.imageOnly)).toEqual([false, true, false])
  expect(deck.pages[1].spans).toEqual([])
  expect(deck.pages[0].spans.length).toBeGreaterThan(0)
  expect(deck.pages[2].spans.length).toBeGreaterThan(0)
})

test('omits standalone bullet glyphs from spans and narration text', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-source-deck-'))
  directories.push(directory)
  const source = join(directory, 'bullets.pdf')
  writeFileSync(source, fixturePdf([
    'BT /F1 30 Tf 1 0 0 1 50 450 Tm (A) Tj 1 0 0 1 80 450 Tm (Wingdings item) Tj 1 0 0 1 50 400 Tm (B) Tj 1 0 0 1 80 400 Tm (Round item) Tj 1 0 0 1 50 350 Tm (C) Tj 1 0 0 1 80 350 Tm (Square item) Tj 1 0 0 1 50 300 Tm (D) Tj 1 0 0 1 80 300 Tm (Hyphen item) Tj 1 0 0 1 50 250 Tm (I) Tj 1 0 0 1 80 250 Tm (Pip item) Tj 1 0 0 1 50 200 Tm (J) Tj 1 0 0 1 80 200 Tm (Hoop item) Tj 1 0 0 1 50 150 Tm (K) Tj 1 0 0 1 80 150 Tm (Slab item) Tj 1 0 0 1 50 100 Tm (L) Tj 1 0 0 1 80 100 Tm (Small item) Tj ET',
  ], true))

  const deck = await readSourceDeck({ id: 'bullets', title: 'Bullets', path: source, workDir: directory, appDataDirectory: directory })

  expect(deck.pages[0].spans.map(span => span.text)).toEqual(['Wingdings item', 'Round item', 'Square item', 'Hyphen item', 'Pip item', 'Hoop item', 'Slab item', 'Small item'])
  expect(deck.pages[0].text).toBe('Wingdings item\nRound item\nSquare item\nHyphen item\nPip item\nHoop item\nSlab item\nSmall item')
})

test('joins separate ordered and lettered list markers to the item text on their line', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-source-deck-'))
  directories.push(directory)
  const source = join(directory, 'markers.pdf')
  writeFileSync(source, fixturePdf([
    'BT /F1 30 Tf 1 0 0 1 50 450 Tm (1.) Tj 1 0 0 1 130 450 Tm (First item) Tj 1 0 0 1 50 400 Tm (a.) Tj 1 0 0 1 130 400 Tm (Second item) Tj 1 0 0 1 50 350 Tm (iv\\)) Tj 1 0 0 1 130 350 Tm (Fourth item) Tj ET',
  ]))

  const deck = await readSourceDeck({ id: 'markers', title: 'Markers', path: source, workDir: directory, appDataDirectory: directory })

  expect(deck.pages[0].spans.map(span => span.text)).toEqual(['1. First item', 'a. Second item', 'iv) Fourth item'])
  expect(deck.pages[0].text).toBe('1. First item\na. Second item\niv) Fourth item')
})

test('rejects paths that are not PDF or PPTX Sources', async () => {
  await expect(readSourceDeck({ id: 'bad', title: 'Bad', path: 'deck.docx', workDir: '.', appDataDirectory: '.' }))
    .rejects.toThrow('A deck Source must be a PDF or PPTX')
})

test('aborts a read when its signal is already aborted', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-source-deck-'))
  directories.push(directory)
  const source = join(directory, 'deck.pdf')
  writeFileSync(source, fixturePdf())
  const controller = new AbortController()
  controller.abort()

  await expect(readSourceDeck({ id: 'aborted', title: 'Aborted', path: source, workDir: directory, appDataDirectory: directory, signal: controller.signal }))
    .rejects.toMatchObject({ name: 'AbortError' })
})
