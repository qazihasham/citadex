import type { Aspect } from "./timeline";

export type Size = { width: number; height: number };
export type Box = Size & { x: number; y: number };

export function canvasSize(aspect: Aspect): Size {
  return aspect === "landscape" ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 };
}

const fullWidthLayouts = new Set([
  'Title', 'Statement', 'Question', 'Quote', 'Closing', 'Section divider',
  'Two columns', 'Definition', 'Big number', 'Number row',
  'Full picture', 'Picture with caption', 'Two pictures', 'Picture grid',
  'Comparison', 'Pros and cons', 'Steps', 'Timeline', 'Cards', 'Cause and effect', 'Code',
])
const splitMediaLayouts = new Set(['Text and picture', 'Picture and text'])

export function columnWidths(safeWidth: number, gap: number, hasMedia: boolean, layout?: string) {
  const text = safeWidth * (splitMediaLayouts.has(layout ?? '') ? 0.55 : fullWidthLayouts.has(layout ?? '') ? 1 : hasMedia ? 0.55 : 0.7)
  return { text, media: hasMedia ? safeWidth - text - gap : 0, gap: hasMedia ? gap : 0 };
}

export function fitImage(image: Size, viewport: Box): Box {
  const scale = Math.min(viewport.width / image.width, viewport.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { x: viewport.x + (viewport.width - width) / 2, y: viewport.y + (viewport.height - height) / 2, width, height };
}

/** Where a Source page is drawn when letterboxed in a viewport, and where each text box of the page lands on it. */
export function fitSourcePage(page: Size, viewport: Box) {
  const image = fitImage(page, viewport);
  const scaleX = image.width / page.width;
  const scaleY = image.height / page.height;
  return {
    image,
    spanBox: (box: Box): Box => ({ x: image.x + box.x * scaleX, y: image.y + box.y * scaleY, width: box.width * scaleX, height: box.height * scaleY }),
  };
}

export function mapImagePoint(point: readonly [number, number], image: Size, viewport: Box) {
  const rendered = fitImage(image, viewport);
  return { x: rendered.x + point[0] * rendered.width, y: rendered.y + point[1] * rendered.height };
}

export function emphasisRingGeometry(box: readonly [number, number, number, number], image: Size, viewport: Box, minimumSize: number, clearance: number, strokeWidth: number) {
  const rendered = fitImage(image, viewport);
  const halfWidth = box[2] * rendered.width / 2;
  const halfHeight = box[3] * rendered.height / 2;
  return {
    x: rendered.x + (box[0] + box[2] / 2) * rendered.width,
    y: rendered.y + (box[1] + box[3] / 2) * rendered.height,
    width: 2 * Math.max(minimumSize / 2, Math.SQRT2 * (halfWidth + clearance) + strokeWidth / 2) / 0.9,
    height: 2 * Math.max(minimumSize / 2, Math.SQRT2 * (halfHeight + clearance) + strokeWidth / 2) / 0.9,
  };
}
