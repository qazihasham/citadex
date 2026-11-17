import { describe, expect, it } from "vitest";
import { getSlideStillTime } from "./still-time";
import type { SceneList } from "./timeline";

describe("getSlideStillTime", () => {
  it("captures a completed slide before the next push transition starts", () => {
    const scenes: SceneList = { slides: [
      { id: "intro", enterAt: 0, title: "Intro", bullets: [], cues: [] },
      {
        id: "details", enterAt: 1, title: "Details",
        bullets: [{ text: "First", at: 1 }, { text: "Highlighted", at: 2, highlight: "Highlighted" }],
        cues: [{ at: 2, type: "laser", target: "figure", point: [0.5, 0.5] }],
      },
      { id: "next", enterAt: 3, title: "Next", bullets: [], cues: [] },
    ] };
    const timings = [
      { index: 1, startSeconds: 0, endSeconds: 2 },
      { index: 2, startSeconds: 5, endSeconds: 8 },
      { index: 3, startSeconds: 20, endSeconds: 23 },
    ];

    expect(getSlideStillTime(scenes, timings, 1, "push")).toBeCloseTo(19.66);
  });

  it("rejects a next-slide boundary that arrives before the slide is fully built", () => {
    const scenes: SceneList = { slides: [
      { id: "details", enterAt: 1, title: "Details", bullets: [{ text: "Late", at: 2, highlight: "Late" }], cues: [] },
      { id: "next", enterAt: 3, title: "Next", bullets: [], cues: [] },
    ] };
    const timings = [
      { index: 1, startSeconds: 0, endSeconds: 2 },
      { index: 2, startSeconds: 5, endSeconds: 8 },
      { index: 3, startSeconds: 5.5, endSeconds: 8 },
    ];

    expect(() => getSlideStillTime(scenes, timings, 0, "push")).toThrow("cannot fit a completed still");
  });

  it("waits for the last layout part and the last span point to finish", () => {
    const timings = [
      { index: 0, startSeconds: 0, endSeconds: 1 },
      { index: 1, startSeconds: 10, endSeconds: 11 },
      { index: 2, startSeconds: 30, endSeconds: 31 },
    ];
    const next = { id: "next", enterAt: 2, title: "Next", bullets: [], cues: [] };
    const parts = { slides: [{ id: "a", enterAt: 0, title: "A", bullets: [], cues: [], parts: [{ spanId: "x", at: 1 }, { spanId: "y", at: 1 }] }, next] };
    expect(getSlideStillTime(parts, timings, 0, "push")).toBeCloseTo(29.66);
    const span = { slides: [{ id: "a", enterAt: 0, title: "A", bullets: [], cues: [{ at: 1, type: "emphasis" as const, target: "span" as const, spanId: "x" }] }, next] };
    expect(getSlideStillTime(span, timings, 0, "push")).toBeCloseTo(29.66);
    const late = { slides: [{ id: "a", enterAt: 0, title: "A", bullets: [], cues: [{ at: 1, type: "laser" as const, target: "span" as const, spanId: "x" }] }, { ...next, enterAt: 1 }] };
    expect(() => getSlideStillTime(late, timings, 0, "push")).toThrow("cannot fit a completed still");
  });
});
