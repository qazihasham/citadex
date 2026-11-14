import { describe, expect, it } from "vitest";
import { createTimeline, type SceneList } from "./timeline";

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
  it.each(["laser", "cursor"] as const)("accepts %s cues and uses the box centre when no point is given", (type) => {
    const timeline = createTimeline({ slides: [{
      id: "target", enterAt: 0, title: "Target", bullets: [],
      cues: [{ at: 0, type, target: "figure", box: [0.2, 0.3, 0.4, 0.2] }],
    }] }, timings, "landscape", "crossfade");
    expect(timeline.stateAt(1).laser).toMatchObject({ x: 0.4, y: 0.4, box: [0.2, 0.3, 0.4, 0.2], emphasisProgress: 1 });
  });

  it("places the laser on an explicit point while retaining the ring's target box", () => {
    const timeline = createTimeline({ slides: [{
      id: "target", enterAt: 0, title: "Target", bullets: [],
      cues: [{ at: 0, type: "laser", target: "figure", point: [0.25, 0.35], box: [0.2, 0.3, 0.4, 0.2] }],
    }] }, timings, "landscape", "crossfade");
    expect(timeline.stateAt(1).laser).toMatchObject({ x: 0.25, y: 0.35, box: [0.2, 0.3, 0.4, 0.2] });
  });

  it("reveals bullets at their sentence boundaries", () => {
    const timeline = createTimeline(sceneList, timings, "landscape", "crossfade");
    expect(timeline.stateAt(3.99).bullets.map((bullet) => bullet.text)).toEqual(["B"]);
    expect(timeline.stateAt(4).bullets.map((bullet) => bullet.text)).toEqual(["B", "C"]);
  });

  it("reports transition, moving laser and reveal progress from absolute time", () => {
    const timeline = createTimeline(sceneList, timings, "landscape", "crossfade");
    const state = timeline.stateAt(2.24);
    expect(state.slide?.id).toBe("second");
    expect(state.transition?.progress).toBeCloseTo(0.8);
    expect(state.laser?.x).toBeCloseTo(0.133333);
    expect(state.laser?.y).toBeCloseTo(0.4);
    expect(state.laser?.progress).toBeCloseTo(0.533333);
    expect(timeline.stateAt(4.8).reveal?.progress).toBeCloseTo(0.888889);
  });

  it("uses portrait layout and portrait wipe direction", () => {
    const timeline = createTimeline(sceneList, timings, "portrait", "wipe");
    const state = timeline.stateAt(2.24);
    expect(state.aspect).toBe("portrait");
    expect(state.transition?.type).toBe("wipe");
    expect(state.transition?.direction).toBe("top-to-bottom");
    expect(state.laser?.x).toBeCloseTo(0.133333);
  });

  it("reveals number layouts from 96% scale without changing the displayed value", () => {
    const timeline = createTimeline({ slides: [{ id: "number", enterAt: 0, title: "Measure", bullets: [], cues: [],
      layoutData: { layout: 'Big number', title: 'Measure', figure: '42%', label: 'Observed', context: 'Study result', bullets: [], citations: [], notes: '' },
    }] }, timings, "landscape", "crossfade");
    expect(timeline.stateAt(0).numberProgress).toBe(0);
    expect(timeline.stateAt(0.26).numberProgress).toBe(1);
    expect(timeline.stateAt(0.26).slide?.layoutData).toMatchObject({ figure: '42%' });
  });

  it("returns an inert state for an empty slide list", () => {
    const timeline = createTimeline({ slides: [] }, timings, "landscape", "push");
    expect(timeline.stateAt(1)).toMatchObject({ slide: null, bullets: [], laser: null, transition: null, reveal: null });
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

  it("fades the laser in, then draws the EmphasisRing after travel finishes", () => {
    const timeline = createTimeline(sceneList, timings, "landscape", "crossfade");
    expect(timeline.stateAt(2.075).laser?.opacity).toBeCloseTo(0.5);
    expect(timeline.stateAt(2.44).laser?.emphasisProgress).toBe(0);
    expect(timeline.stateAt(2.45).laser?.emphasisProgress).toBe(0);
    expect(timeline.stateAt(2.58).laser?.emphasisProgress).toBeCloseTo(0.5);
    expect(timeline.stateAt(2.71).laser?.emphasisProgress).toBeCloseTo(1);
    const later = timeline.stateAt(2.71);
    timeline.stateAt(2);
    expect(timeline.stateAt(2.71)).toEqual(later);
  });

  it("sequences laser travel, ring drawing, hold and a shared fade without a gap", () => {
    const timeline = createTimeline(sceneList, timings, "landscape", "crossfade");
    expect(timeline.stateAt(1.999).laser).toBeNull();
    expect(timeline.stateAt(2).laser).toMatchObject({ progress: 0, opacity: 0, emphasisProgress: 0, emphasisOpacity: 0 });
    expect(timeline.stateAt(2.075).laser?.opacity).toBeCloseTo(0.5);
    expect(timeline.stateAt(2.15).laser?.opacity).toBeCloseTo(1);
    expect(timeline.stateAt(2.449).laser).toMatchObject({ emphasisProgress: 0, emphasisOpacity: 0 });
    expect(timeline.stateAt(2.45).laser).toMatchObject({ progress: 1, opacity: 1, emphasisProgress: 0, emphasisOpacity: 1 });
    expect(timeline.stateAt(2.451).laser!.emphasisProgress).toBeGreaterThan(0);
    expect(timeline.stateAt(2.58).laser?.emphasisProgress).toBeCloseTo(0.5);
    for (const time of [2.71, 3.609, 3.61]) {
      const laser = timeline.stateAt(time).laser!;
      expect(laser.emphasisProgress).toBeCloseTo(1);
      expect(laser.opacity).toBeCloseTo(1);
      expect(laser.emphasisOpacity).toBeCloseTo(1);
    }
    const fading = timeline.stateAt(3.7).laser!;
    expect(fading.opacity).toBeCloseTo(0.5);
    expect(fading.emphasisOpacity).toBeCloseTo(0.5);
    expect(timeline.stateAt(3.79).laser).toBeNull();
    expect(timeline.stateAt(5).laser).toBeNull();
    // Seeking backwards reconstructs the gesture without playback timers.
    expect(timeline.stateAt(2.58).laser?.emphasisProgress).toBeCloseTo(0.5);
  });
});


  it("returns an empty bullet state for a slide with no bullets", () => {
    const timeline = createTimeline({ slides: [{ id: "empty", enterAt: 0, title: "Empty", bullets: [], cues: [] }] }, timings, "portrait", "crossfade");
    expect(timeline.stateAt(0)).toMatchObject({ slide: { id: "empty" }, bullets: [], laser: null, reveal: null });
  });

