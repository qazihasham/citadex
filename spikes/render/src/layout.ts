import type { Aspect } from "./timeline.js";

export type Size = { width: number; height: number };
export type Box = Size & { x: number; y: number };

export function canvasSize(aspect: Aspect): Size {
  return aspect === "landscape" ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 };
}

export function columnWidths(safeWidth: number, gap: number, hasMedia: boolean) {
  const text = safeWidth * (hasMedia ? 0.55 : 0.7);
  return { text, media: hasMedia ? safeWidth - text - gap : 0, gap: hasMedia ? gap : 0 };
}

/** The centered rendered image rectangle for object-fit: contain. */
export function fitImage(image: Size, viewport: Box): Box {
  const scale = Math.min(viewport.width / image.width, viewport.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { x: viewport.x + (viewport.width - width) / 2, y: viewport.y + (viewport.height - height) / 2, width, height };
}

export function mapImagePoint(point: readonly [number, number], image: Size, viewport: Box) {
  const rendered = fitImage(image, viewport);
  return { x: rendered.x + point[0] * rendered.width, y: rendered.y + point[1] * rendered.height };
}
