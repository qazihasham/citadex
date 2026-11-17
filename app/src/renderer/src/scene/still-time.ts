import type { SceneList, Timing, TransitionType } from "./timeline";
const defaultMotion = {
  bulletSeconds: 0.28,
  bulletStaggerSeconds: 0.06,
  crossfadeSeconds: 0.3,
  pushSeconds: 0.34,
  wipeSeconds: 0.34,
  laserMoveSeconds: 0.45,
  emphasisSeconds: 0.26,
  emphasisHoldSeconds: 0.9,
  emphasisOutSeconds: 0.18,
  highlightSeconds: 0.4,
};

/** Return a fully-built slide still before the next slide's transition begins. */
export function getSlideStillTime(scenes: SceneList, timings: Timing[], slideIndex: number, transitionType: TransitionType, durations: Partial<typeof defaultMotion> = {}) {
  const slide = scenes.slides[slideIndex];
  if (!slide) throw new Error(`No slide at index ${slideIndex}`);
  const motion = { ...defaultMotion, ...durations };
  const transitionSeconds = transitionType === "crossfade" ? motion.crossfadeSeconds
    : transitionType === "push" ? motion.pushSeconds : motion.wipeSeconds;
  const sentenceTime = (index: number) => {
    const timing = timings.find((entry) => entry.index === index);
    if (!timing) throw new Error(`No timing found for sentence ${index}`);
    return timing.startSeconds;
  };

  const slideStart = sentenceTime(slide.enterAt);
  let completeAt = slideStart + transitionSeconds;
  for (const [index, bullet] of slide.bullets.entries()) {
    const bulletStart = sentenceTime(bullet.at);
    completeAt = Math.max(completeAt, bulletStart + index * motion.bulletStaggerSeconds + motion.bulletSeconds);
    if (bullet.highlight) completeAt = Math.max(completeAt, bulletStart + motion.highlightSeconds);
  }
  const partRanks = new Map<number, number>();
  for (const part of slide.parts ?? []) {
    const rank = partRanks.get(part.at) ?? 0;
    partRanks.set(part.at, rank + 1);
    completeAt = Math.max(completeAt, sentenceTime(part.at) + rank * motion.bulletStaggerSeconds + motion.bulletSeconds);
  }
  for (const cue of slide.cues) {
    if (cue.target === "span") {
      completeAt = Math.max(completeAt, sentenceTime(cue.at) + motion.emphasisSeconds + motion.emphasisHoldSeconds + motion.emphasisOutSeconds);
      continue;
    }
    if (cue.type !== "laser" && cue.type !== "cursor") continue;
    completeAt = Math.max(completeAt, sentenceTime(cue.at) + motion.laserMoveSeconds + motion.emphasisSeconds + motion.emphasisHoldSeconds + motion.emphasisOutSeconds);
  }

  const nextSlide = scenes.slides[slideIndex + 1];
  if (!nextSlide) return completeAt;
  const captureAt = sentenceTime(nextSlide.enterAt) - transitionSeconds;
  if (captureAt < completeAt) throw new Error(`Slide ${slide.id} cannot fit a completed still before slide ${nextSlide.id}`);
  return captureAt;
}

