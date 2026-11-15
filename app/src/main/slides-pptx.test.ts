import JSZip from 'jszip'
import { expect, test } from 'vitest'
import { buildSlidesPptx } from './slides-pptx'
import type { ScenePageManifest } from '../shared/scene-export'

const picture = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
const page: ScenePageManifest = {
  layout: 'Bullets', width: 1920, height: 1080, background: 'FAF8F3', notes: 'Explain the result.\n[1] Study · 4\n“Observed evidence.”',
  elements: [
    { type: 'text', box: { x: 144, y: 144, width: 720, height: 96 }, runs: [
      { text: 'Observed ', fontFamily: 'Lora', fontSize: 48, fontWeight: 700, color: '102030', italic: false },
      { text: '[1]', fontFamily: 'Inter', fontSize: 24, fontWeight: 400, color: '405060', italic: false },
    ] },
    { type: 'picture', box: { x: 1008, y: 288, width: 576, height: 432 }, src: picture, fit: 'contain', naturalWidth: 1, naturalHeight: 1, credit: 'Figure 1 · Study', alt: 'Observed result' },
    { type: 'text', box: { x: 1008, y: 720, width: 576, height: 48 }, runs: [{ text: 'Figure 1 · Study', fontFamily: 'Inter', fontSize: 24, fontWeight: 400, color: '405060', italic: false }] },
  ],
}

test('writes editable text runs, measured geometry, pictures, background and speaker notes into the PPTX', async () => {
  const zip = await JSZip.loadAsync(await buildSlidesPptx('Findings', [page]))
  const xml = await zip.file('ppt/slides/slide1.xml')!.async('string')
  expect(xml).toContain('<a:t>Observed </a:t>')
  expect(xml).toContain('<a:t>[1]</a:t>')
  expect(xml).toContain('typeface="Lora"')
  expect(xml).toContain('sz="2400"')
  expect(xml).toContain('b="1"')
  expect(xml).toContain('val="102030"')
  expect(xml).toContain('val="FAF8F3"')
  expect(xml).toContain('<a:off x="914400" y="914400"/>')
  expect(xml).toContain('<p:pic>')
  expect(xml).toContain('Figure 1 · Study')
  expect(Object.keys(zip.files).filter(name => /^ppt\/media\/.*\.png$/.test(name))).toHaveLength(1)
  expect(await zip.file('ppt/presentation.xml')!.async('string')).toContain('cx="12192000" cy="6858000"')
  const notes = await zip.file('ppt/notesSlides/notesSlide1.xml')!.async('string')
  expect(notes).toContain('Explain the result.')
  expect(notes).toContain('Observed evidence.')
  expect(notes).toContain('[1] Study · 4')
})

test('writes one wrapping text shape per block with all runs and only explicit line breaks', async () => {
  const manifest = structuredClone(page)
  manifest.elements = [
    { type: 'text', box: { x: 144, y: 144, width: 720, height: 120 }, runs: [
      { text: 'A title long enough to wrap across two lines', fontFamily: 'Lora', fontSize: 80, fontWeight: 700, color: '102030', italic: false },
    ], lineSpacing: 60 },
    { type: 'text', box: { x: 184, y: 300, width: 560, height: 180 }, runs: [
      { text: 'A bullet long enough to wrap across three lines with ', fontFamily: 'Inter', fontSize: 48, fontWeight: 400, color: '102030', italic: false },
      { text: 'emphasis', fontFamily: 'Inter', fontSize: 48, fontWeight: 700, color: '102030', italic: false },
      { text: '[1]', fontFamily: 'Inter', fontSize: 24, fontWeight: 400, color: '405060', italic: false },
    ], lineSpacing: 60 },
    { type: 'text', box: { x: 144, y: 600, width: 720, height: 120 }, runs: [
      { text: 'def', fontFamily: 'JetBrains Mono', fontSize: 32, fontWeight: 400, color: '325B73', italic: false },
      { text: ' count_matches():\n    return 1', fontFamily: 'JetBrains Mono', fontSize: 32, fontWeight: 400, color: '102030', italic: false },
    ] },
  ]
  const zip = await JSZip.loadAsync(await buildSlidesPptx('Editable blocks', [manifest]))
  const xml = await zip.file('ppt/slides/slide1.xml')!.async('string')
  const shapes = xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g)!
  expect(shapes).toHaveLength(3)
  for (const shape of shapes) expect(shape).toContain('wrap="square"')
  expect(shapes[0]).toContain('<a:t>A title long enough to wrap across two lines</a:t>')
  expect(shapes[0].match(/<a:p>/g)).toHaveLength(1)
  expect(shapes[1].match(/<a:t>/g)).toHaveLength(3)
  expect(shapes[1]).toContain('<a:t>emphasis</a:t>')
  expect(shapes[1]).toContain('<a:t>[1]</a:t>')
  expect(shapes[1]).toContain('<a:off x="1168400" y="1905000"/>')
  expect(shapes[1]).toContain('<a:ext cx="3556000" cy="1143000"/>')
  expect(shapes[1]).toContain('<a:spcPts val="3000"/>')
  expect(shapes[1].match(/<a:p>/g)).toHaveLength(1)
  expect(shapes[2]).toContain('<a:t>def</a:t>')
  expect(shapes[2]).toContain('typeface="JetBrains Mono"')
  expect(shapes[2]).toContain('val="325B73"')
  expect(shapes[2].match(/<a:p>/g)).toHaveLength(2)
})

test.each([
  ['contain', '<a:srcRect l="-16667" r="-16667" t="0" b="0"/>'],
  ['cover', '<a:srcRect l="0" r="0" t="12500" b="12500"/>'],
] as const)('preserves the natural picture aspect ratio with %s sizing', async (fit, expected) => {
  const manifest = structuredClone(page)
  for (const element of manifest.elements) if (element.type === 'picture') element.fit = fit
  const zip = await JSZip.loadAsync(await buildSlidesPptx('Findings', [manifest]))
  const xml = await zip.file('ppt/slides/slide1.xml')!.async('string')
  expect(xml).toContain(expected)
  expect(xml).toContain('<a:ext cx="3657600" cy="2743200"/>')
})
