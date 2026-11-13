import { describe, expect, it } from "vitest";
import { createTimeline, type SceneList } from "../src/timeline.js";

const timings = [
  { index: 0, startSeconds: 0, endSeconds: 2 },
  { index: 1, startSeconds: 2, endSeconds: 4 },
  { index: 2, startSeconds: 4, endSeconds: 6 },
];

const sceneList: SceneList = {
  slides: [
    { id: "first", enterAt: 0, title: "First", bullets: [{ text: "A", at: 0 }], cues: [] },
    {
      id: "second", enterAt: 1, title: "Second", bullets: [{ text: "B", at: 1 }, { text: "C", at: 2 }],
      illustration: { src: "image.png", alt: "A diagram" },
      cues: [
        { at: 1, type: "cursor", target: "illustration", point: [0.25, 0.75] },
        { at: 2, type: "reveal", target: "illustration" },
      ],
    },
  ],
};

describe("stateAt", () => {
  it("reveals bullets at their sentence boundaries", () => {
    const timeline = createTimeline(sceneList, timings, "landscape", "crossfade");
    expect(timeline.stateAt(3.99).bullets.map((bullet) => bullet.text)).toEqual(["B"]);
    expect(timeline.stateAt(4).bullets.map((bullet) => bullet.text)).toEqual(["B", "C"]);
  });

  it("reports transition, moving cursor and reveal progress from absolute time", () => {
    const timeline = createTimeline(sceneList, timings, "landscape", "crossfade");
    const state = timeline.stateAt(2.24);
    expect(state.slide?.id).toBe("second");
    expect(state.transition?.progress).toBeCloseTo(0.5);
    expect(state.cursor?.x).toBeCloseTo(0.085714);
    expect(state.cursor?.y).toBeCloseTo(0.257143);
    expect(state.cursor?.progress).toBeCloseTo(0.342857);
    expect(timeline.stateAt(4.8).reveal?.progress).toBeCloseTo(0.5);
  });

  it("uses portrait layout and portrait wipe direction", () => {
    const timeline = createTimeline(sceneList, timings, "portrait", "wipe");
    const state = timeline.stateAt(2.24);
    expect(state.aspect).toBe("portrait");
    expect(state.transition?.type).toBe("wipe");
    expect(state.transition?.direction).toBe("top-to-bottom");
    expect(state.cursor?.x).toBeCloseTo(0.085714);
  });

  it("returns an inert state for an empty slide list", () => {
    const timeline = createTimeline({ slides: [] }, timings, "landscape", "push");
    expect(timeline.stateAt(1)).toMatchObject({ slide: null, bullets: [], cursor: null, transition: null, reveal: null });
  });

  it("sweeps a highlighted phrase from its sentence boundary", () => {
    const timeline = createTimeline({ slides: [{
      id: "highlight", enterAt: 0, title: "Highlight", cues: [],
      bullets: [{ text: "eight channels at 700 Hz", highlight: "eight channels at 700 Hz", at: 1 }],
    }] }, timings, "landscape", "crossfade");
    expect(timeline.stateAt(1.99).bullets).toEqual([]);
    expect(timeline.stateAt(2).bullets[0].highlightProgress).toBe(0);
    expect(timeline.stateAt(2.2).bullets[0].highlightProgress).toBeCloseTo(0.5);
    expect(timeline.stateAt(2.4).bullets[0].highlightProgress).toBeCloseTo(1);
  });

  it("fades the cursor in, then draws the EmphasisRing after travel finishes", () => {
    const timeline = createTimeline(sceneList, timings, "landscape", "crossfade");
    expect(timeline.stateAt(2.1).cursor?.opacity).toBeCloseTo(0.5);
    expect(timeline.stateAt(2.69).cursor?.emphasisProgress).toBe(0);
    expect(timeline.stateAt(2.7).cursor?.emphasisProgress).toBe(0);
    expect(timeline.stateAt(2.88).cursor?.emphasisProgress).toBeCloseTo(0.5);
    expect(timeline.stateAt(3.06).cursor?.emphasisProgress).toBeCloseTo(1);
    const later = timeline.stateAt(3.06);
    timeline.stateAt(2);
    expect(timeline.stateAt(3.06)).toEqual(later);
  });
});


  it("returns an empty bullet state for a slide with no bullets", () => {
    const timeline = createTimeline({ slides: [{ id: "empty", enterAt: 0, title: "Empty", bullets: [], cues: [] }] }, timings, "portrait", "crossfade");
    expect(timeline.stateAt(0)).toMatchObject({ slide: { id: "empty" }, bullets: [], cursor: null, reveal: null });
  });
