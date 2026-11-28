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

  it("shows a span highlight as a quick sweep that fades out fast with the laser and ring, and never lingers", () => {
    const timeline = createTimeline({ slides: [{
      id: "span", enterAt: 0, title: "Span", bullets: [],
      cues: [{ at: 1, type: "highlight", target: "span", spanId: "line" }],
    }] }, timings, "landscape", "crossfade");
    const highlightOf = (time: number) => timeline.stateAt(time).spanPointers!.find((pointer) => pointer.type === "highlight");
    expect(highlightOf(1.99)).toBeUndefined();
    expect(highlightOf(2)).toMatchObject({ spanId: "line", progress: 0, opacity: 1 });
    expect(highlightOf(2.2)?.progress).toBeCloseTo(0.5);
    expect(highlightOf(2.4)?.progress).toBeCloseTo(1);
    expect(highlightOf(3)).toMatchObject({ progress: 1, opacity: 1 });
    expect(highlightOf(2 + 0.26 + 0.9 + 0.09)?.opacity).toBeCloseTo(0.5);
    expect(timeline.stateAt(2 + 0.26 + 0.9 + 0.18).spanPointers).toEqual([]);
    // A span highlight is not a code highlight.
    expect(timeline.stateAt(3).codeHighlight).toBeNull();
  });

  it("shows a span laser and ring as one quick point that fades out fast and never lingers", () => {
    // Sentence 1 starts at 2 s and sentence 2 at 4 s (see `timings`).
    const timeline = createTimeline({ slides: [{
      id: "span", enterAt: 0, title: "Span", bullets: [],
      cues: [
        { at: 1, type: "laser", target: "span", spanId: "claim" },
        { at: 1, type: "emphasis", target: "span", spanId: "claim" },
        { at: 2, type: "emphasis", target: "span", spanId: "other" },
      ],
    }] }, timings, "landscape", "crossfade");
    const laserOf = (time: number) => timeline.stateAt(time).spanPointers!.find((pointer) => pointer.type === "laser");
    const ringOf = (time: number, spanId = "claim") => timeline.stateAt(time).spanPointers!.find((pointer) => pointer.type === "emphasis" && pointer.spanId === spanId);
    expect(timeline.stateAt(1.99).spanPointers).toEqual([]);
    expect(timeline.stateAt(1.99).laser).toBeNull();
    expect(laserOf(2)).toMatchObject({ spanId: "claim", progress: 0, opacity: 0 });
    expect(laserOf(2.075)?.opacity).toBeCloseTo(0.5);
    expect(laserOf(2.15)?.opacity).toBeCloseTo(1);
    expect(ringOf(2)).toMatchObject({ progress: 0, opacity: 1 });
    expect(ringOf(2.13)?.progress).toBeCloseTo(0.5);
    expect(ringOf(2.26)?.progress).toBeCloseTo(1);
    // Holds briefly, then both fade together over the emphasis-out time.
    expect(laserOf(3)?.opacity).toBeCloseTo(1);
    expect(ringOf(3)?.opacity).toBeCloseTo(1);
    expect(laserOf(2 + 0.26 + 0.9 + 0.09)?.opacity).toBeCloseTo(0.5);
    expect(ringOf(2 + 0.26 + 0.9 + 0.09)?.opacity).toBeCloseTo(0.5);
    expect(timeline.stateAt(2 + 0.26 + 0.9 + 0.18).spanPointers).toEqual([]);
    expect(timeline.stateAt(3.5).spanPointers).toEqual([]);
    expect(ringOf(4, "other")).toMatchObject({ progress: 0, opacity: 1 });
    // Seeking backwards reconstructs the same pointers.
    const later = timeline.stateAt(2.13);
    timeline.stateAt(4.1);
    expect(timeline.stateAt(2.13)).toEqual(later);
  });

  it("carries showLaser (on when not set) and, when off, drops span laser pointers but keeps ring and highlighter", () => {
    const slides: SceneList["slides"] = [{
      id: "span", enterAt: 0, title: "Span", bullets: [],
      cues: [
        { at: 1, type: "laser", target: "span", spanId: "claim" },
        { at: 1, type: "emphasis", target: "span", spanId: "claim" },
        { at: 1, type: "highlight", target: "span", spanId: "claim" },
        { at: 1, type: "cursor", target: "illustration", point: [0.5, 0.5] },
      ],
    }];
    const typesAt = (list: SceneList) => createTimeline(list, timings, "landscape", "crossfade").stateAt(2.5).spanPointers!.map((pointer) => pointer.type).sort();
    expect(typesAt({ slides })).toEqual(["emphasis", "highlight", "laser"]);
    expect(typesAt({ showLaser: true, slides })).toEqual(["emphasis", "highlight", "laser"]);
    expect(typesAt({ showLaser: false, slides })).toEqual(["emphasis", "highlight"]);
    expect(createTimeline({ slides }, timings, "landscape", "crossfade").stateAt(2.5).showLaser).toBe(true);
    // The `cursor` cue is the same laser dot as `laser`: it shares the one laser state, so Show the laser pointer governs it too.
    const off = createTimeline({ showLaser: false, slides }, timings, "landscape", "crossfade").stateAt(2.5);
    expect(off.showLaser).toBe(false);
    expect(off.laser).toMatchObject({ target: "illustration" });
    expect(createTimeline({ showLaser: false, slides: [] }, timings, "landscape", "crossfade").stateAt(0).showLaser).toBe(false);
  });

  it("reveals layout parts at their sentence, staggered when said together, and carries showCitations", () => {
    const list: SceneList = { showCitations: false, slides: [{
      id: "parts", enterAt: 0, title: "Parts", bullets: [], cues: [],
      parts: [{ spanId: "a", at: 1 }, { spanId: "b", at: 1 }, { spanId: "c", at: 2 }],
    }] };
    const timeline = createTimeline(list, timings, "landscape", "crossfade");
    expect(timeline.stateAt(0).parts).toEqual([{ spanId: "a", progress: 0 }, { spanId: "b", progress: 0 }, { spanId: "c", progress: 0 }]);
    const state = timeline.stateAt(2.14);
    expect(state.parts?.map((part) => part.spanId)).toEqual(["a", "b", "c"]);
    expect(state.parts![0].progress).toBeCloseTo(0.5);
    expect(state.parts![1].progress).toBeCloseTo((0.14 - 0.06) / 0.28);
    expect(state.parts![2].progress).toBe(0);
    expect(state.showCitations).toBe(false);
    expect(createTimeline({ slides: list.slides }, timings, "landscape", "crossfade").stateAt(0).showCitations).toBe(true);
    expect(createTimeline({ slides: [{ id: "none", enterAt: 0, title: "None", bullets: [], cues: [] }] }, timings, "landscape", "crossfade").stateAt(0).parts).toBeUndefined();
  });

  it("starts a bullet's highlighter at its own cue sentence when one is given", () => {
    const timeline = createTimeline({ slides: [{
      id: "highlight", enterAt: 0, title: "Highlight", cues: [],
      bullets: [{ text: "eight channels", highlight: "eight", at: 0, highlightAt: 1 }],
    }] }, timings, "landscape", "crossfade");
    expect(timeline.stateAt(1.99).bullets[0].highlightProgress).toBe(0);
    expect(timeline.stateAt(2.2).bullets[0].highlightProgress).toBeCloseTo(0.5);
  });
});


  it("returns an empty bullet state for a slide with no bullets", () => {
    const timeline = createTimeline({ slides: [{ id: "empty", enterAt: 0, title: "Empty", bullets: [], cues: [] }] }, timings, "portrait", "crossfade");
    expect(timeline.stateAt(0)).toMatchObject({ slide: { id: "empty" }, bullets: [], laser: null, reveal: null });
  });

