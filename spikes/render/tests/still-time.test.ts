import { describe, expect, it } from "vitest";
import { getSlideStillTime } from "../src/still-time.mjs";
import type { SceneList } from "../src/timeline.js";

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
});
