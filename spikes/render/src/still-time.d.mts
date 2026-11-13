import type { SceneList, Timing, TransitionType } from "./timeline.js";

export interface StillMotionDurations {
  bulletSeconds?: number;
  bulletStaggerSeconds?: number;
  crossfadeSeconds?: number;
  pushSeconds?: number;
  wipeSeconds?: number;
  laserMoveSeconds?: number;
  emphasisSeconds?: number;
  emphasisHoldSeconds?: number;
  emphasisOutSeconds?: number;
  highlightSeconds?: number;
}

export function getSlideStillTime(
  scenes: SceneList,
  timings: Timing[],
  slideIndex: number,
  transitionType: TransitionType,
  durations?: StillMotionDurations,
): number;
