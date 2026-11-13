import { describe, expect, it } from "vitest";
import { canvasSize, columnWidths, emphasisRingGeometry, fitImage, mapImagePoint } from "../src/layout.js";
import { captureSize } from "../src/capture.cjs";

it("captures each aspect at its output canvas size", () => {
  expect(captureSize("landscape")).toEqual({ width: 1920, height: 1080 });
  expect(captureSize("portrait")).toEqual({ width: 1080, height: 1920 });
});

describe("Scene columns", () => {
  it("reserves 55% of the safe width for text and a separate gap before media", () => {
    const columns = columnWidths(1696, 64, true);
    expect(columns.text).toBeCloseTo(932.8);
    expect(columns.media).toBeCloseTo(699.2);
    expect(columns.gap).toBe(64);
  });

  it("caps a slide without media at 70% of the safe width", () => {
    expect(columnWidths(1696, 64, false).text).toBeCloseTo(1187.2);
    expect(columnWidths(1696, 64, false)).toMatchObject({ media: 0, gap: 0 });
  });
});

describe("image coordinates", () => {
  it("maps the figure cell through vertical letterboxing, excluding the caption", () => {
    const image = { width: 1000, height: 500 };
    const viewport = { x: 20, y: 30, width: 400, height: 400 };
    expect(fitImage(image, viewport)).toEqual({ x: 20, y: 130, width: 400, height: 200 });
    expect(mapImagePoint([0.2, 0.15], image, viewport)).toEqual({ x: 100, y: 160 });
  });

  it("maps through horizontal letterboxing at an offset from the canvas origin", () => {
    expect(mapImagePoint([0.25, 0.75], { width: 500, height: 1000 }, { x: 100, y: 50, width: 400, height: 200 }))
      .toEqual({ x: 275, y: 200 });
  });

  it("fills the width without letterboxing when the image has its natural ratio", () => {
    expect(fitImage({ width: 1280, height: 720 }, { x: 0, y: 0, width: 640, height: 360 }))
      .toEqual({ x: 0, y: 0, width: 640, height: 360 });
  });
});

it("uses the exact landscape and portrait canvas units", () => {
  expect(canvasSize("landscape")).toEqual({ width: 1920, height: 1080 });
  expect(canvasSize("portrait")).toEqual({ width: 1080, height: 1920 });
});

describe("EmphasisRing geometry", () => {
  it("centres on the image box through letterboxing and clears every padded corner, even at 90% scale", () => {
    const ring = emphasisRingGeometry([0.2, 0.15, 0.4, 0.2], { width: 1000, height: 500 },
      { x: 20, y: 30, width: 400, height: 400 }, 120, 16, 6);
    expect(ring.x).toBe(180);
    expect(ring.y).toBe(180);
    // The mapped target is 160 x 40. Its padded corners are 96 x 36 from the centre.
    const innerRadiusX = ring.width * 0.9 / 2 - 3;
    const innerRadiusY = ring.height * 0.9 / 2 - 3;
    expect((96 / innerRadiusX) ** 2 + (36 / innerRadiusY) ** 2).toBeLessThanOrEqual(1);
  });

  it("keeps both dimensions above the minimum for a tiny target", () => {
    const ring = emphasisRingGeometry([0.5, 0.25, 0.01, 0.01], { width: 400, height: 200 },
      { x: 0, y: 0, width: 400, height: 200 }, 120, 16, 6);
    expect(ring.x).toBe(202);
    expect(ring.y).toBe(51);
    expect(ring.width * 0.9).toBeGreaterThanOrEqual(120);
    expect(ring.height * 0.9).toBeGreaterThanOrEqual(120);
  });
});
