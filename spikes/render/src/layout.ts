import type { Aspect } from "./timeline.js";
import { captureSize } from "./capture.cjs";

export type Size = { width: number; height: number };
export type Box = Size & { x: number; y: number };

export function canvasSize(aspect: Aspect): Size {
  return captureSize(aspect);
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

/** Centre and full dimensions of an ellipse enclosing an image-fraction target box. */
export function emphasisRingGeometry(
  box: readonly [number, number, number, number], image: Size, viewport: Box,
  minimumSize: number, clearance: number, strokeWidth: number,
) {
  const rendered = fitImage(image, viewport);
  const halfWidth = box[2] * rendered.width / 2;
  const halfHeight = box[3] * rendered.height / 2;
  // sqrt(2) circumscribes all four padded corners. Allow for the inward half of
  // the stroke and the spec's initial 90% scale throughout the drawing motion.
  return {
    x: rendered.x + (box[0] + box[2] / 2) * rendered.width,
    y: rendered.y + (box[1] + box[3] / 2) * rendered.height,
    width: 2 * Math.max(minimumSize / 2, Math.SQRT2 * (halfWidth + clearance) + strokeWidth / 2) / 0.9,
    height: 2 * Math.max(minimumSize / 2, Math.SQRT2 * (halfHeight + clearance) + strokeWidth / 2) / 0.9,
  };
}
