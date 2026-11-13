import { describe, expect, it } from "vitest";
import { canvasSize, columnWidths, fitImage, mapImagePoint } from "../src/layout.js";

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
