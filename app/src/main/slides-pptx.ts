import pptxgen from 'pptxgenjs'
import { scenePixelsPerInch, type SceneBox, type ScenePageManifest } from '../shared/scene-export'

/** Pure builder: all geometry, fonts and colours come from the measured Scene. */
export async function buildSlidesPptx(title: string, pages: readonly ScenePageManifest[]): Promise<Buffer> {
  if (!pages.length) throw new Error('The deck has no pages')
  const pptx = new pptxgen()
  const first = pages[0]
  pptx.defineLayout({ name: 'Scene', width: first.width / scenePixelsPerInch, height: first.height / scenePixelsPerInch })
  pptx.layout = 'Scene'
  pptx.title = title
  pptx.author = 'Citadex'
  const position = (box: SceneBox) => ({ x: box.x / scenePixelsPerInch, y: box.y / scenePixelsPerInch, w: box.width / scenePixelsPerInch, h: box.height / scenePixelsPerInch })
  for (const page of pages) {
    if (page.width !== first.width || page.height !== first.height) throw new Error('Deck pages must have the same canvas size')
    const slide = pptx.addSlide()
    slide.background = { color: page.background }
    for (const element of page.elements) {
      const box = position(element.box)
      if (element.type === 'text') {
        slide.addText(element.runs.map(run => ({ text: run.text, options: {
          fontFace: run.fontFamily, fontSize: run.fontSize * 72 / scenePixelsPerInch,
          bold: run.fontWeight >= 600, italic: run.italic, color: run.color,
        } })), { ...box, margin: 0, valign: 'top', wrap: true, fit: 'none', align: element.align, paraSpaceAfter: 0, paraSpaceBefore: 0,
          ...(element.lineSpacing ? { lineSpacing: element.lineSpacing * 72 / scenePixelsPerInch } : {}) })
      } else if (element.type === 'picture') {
        if (!element.src.startsWith('data:image/')) throw new Error('PPTX pictures must be resolved to local image data')
        slide.addImage({ data: element.src, x: box.x, y: box.y,
          // PptxGenJS derives the source aspect from w/h, then fits it into sizing.w/h.
          w: (element.naturalWidth || element.box.width) / scenePixelsPerInch,
          h: (element.naturalHeight || element.box.height) / scenePixelsPerInch,
          sizing: { type: element.fit, w: box.w, h: box.h }, altText: [element.alt, element.credit].filter(Boolean).join(' · ') })
      } else {
        const shape = element.kind === 'line' ? pptx.ShapeType.line
          : element.radius >= Math.min(element.box.width, element.box.height) / 2 ? pptx.ShapeType.ellipse
            : element.radius ? pptx.ShapeType.roundRect : pptx.ShapeType.rect
        slide.addShape(shape, {
          rectRadius: element.radius / scenePixelsPerInch, rotate: element.rotate,
          ...box, fill: element.fill ? { color: element.fill, transparency: element.fillTransparency } : { color: page.background, transparency: 100 },
          line: element.line ? { color: element.line, width: element.lineWidth * 72 / scenePixelsPerInch } : { color: page.background, transparency: 100 },
        })
      }
    }
    slide.addNotes(page.notes)
  }
  return Buffer.from(await pptx.write({ outputType: 'nodebuffer', compression: true }) as Buffer)
}
