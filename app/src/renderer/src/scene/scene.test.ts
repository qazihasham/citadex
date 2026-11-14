import { describe, expect, it } from "vitest";
import { createTimeline } from "./timeline";
import { canvasSize, fitImage, columnWidths } from "./layout";
import { splitOverflow } from "./overflow";
import type { DeckSlide } from "../../../shared/deck";

const slide: DeckSlide = { kind: "content", title: "A title", bullets: [{ id: "b1", text: "One", subBullets: [] }, { id: "b2", text: "Two", subBullets: [] }], citations: [], notes: "" };

describe("scene renderer foundations", () => {
  it("selects the active slide and reveals bullets from timing", () => {
    const timeline = createTimeline({ slides: [
      { id: "one", enterAt: 0, title: "One", bullets: [{ text: "First", at: 1 }], cues: [] },
      { id: "two", enterAt: 2, title: "Two", bullets: [], cues: [] },
    ] }, [{ index: 0, startSeconds: 0, endSeconds: 1 }, { index: 1, startSeconds: 1, endSeconds: 2 }, { index: 2, startSeconds: 2, endSeconds: 3 }], "landscape", "crossfade");
    expect(timeline.stateAt(0.5).slide?.title).toBe("One");
    expect(timeline.stateAt(0.5).bullets).toHaveLength(0);
    expect(timeline.stateAt(1).bullets[0].text).toBe("First");
    expect(timeline.stateAt(2).slide?.title).toBe("Two");
  });

  it("uses the supported canvas sizes and fits media without cropping", () => {
    expect(canvasSize("landscape")).toEqual({ width: 1920, height: 1080 });
    expect(canvasSize("portrait")).toEqual({ width: 1080, height: 1920 });
    expect(fitImage({ width: 2, height: 1 }, { x: 0, y: 0, width: 100, height: 100 })).toEqual({ x: 0, y: 25, width: 100, height: 50 });
    expect(columnWidths(1000, 40, true)).toEqual({ text: 550, media: 410, gap: 40 });
  });

  it("splits overflowing bullets across slides without changing their order", () => {
    const oversized = { ...slide, bullets: Array.from({ length: 4 }, (_, index) => ({ id: `b${index}`, text: `Bullet ${index}`, subBullets: [] })) };
    const pages = splitOverflow(oversized, (candidate) => candidate.bullets.length * 20, 45);
    expect(pages.map((page) => page.bullets.map((bullet) => bullet.text))).toEqual([["Bullet 0", "Bullet 1"], ["Bullet 2", "Bullet 3"]]);
  });
});
