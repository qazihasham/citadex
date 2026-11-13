export type Aspect = "landscape" | "portrait";
export type TransitionType = "crossfade" | "push" | "wipe";
export type CueTarget = "illustration" | "figure";
export type Timing = { index: number; startSeconds: number; endSeconds: number };
export type Bullet = { text: string; at: number; strong?: string[]; highlight?: string };
export type Cue =
  | { at: number; type: "cursor"; target: CueTarget; point: [number, number] }
  | { at: number; type: "reveal"; target: "illustration" };
export type Slide = {
  id: string;
  enterAt: number;
  kicker?: string;
  title: string;
  bullets: Bullet[];
  illustration?: { src: string; alt: string };
  figure?: { src: string; alt: string; credit: string };
  cues: Cue[];
};
export type SceneList = { audio?: string; timings?: string; slides: Slide[] };
export type CursorState = {
  x: number; y: number; target: CueTarget; progress: number;
  opacity: number; emphasisProgress: number;
};
export type SceneState = {
  time: number;
  aspect: Aspect;
  slide: Slide | null;
  bullets: Array<Bullet & { progress: number; highlightProgress: number }>;
  cursor: CursorState | null;
  transition: null | { type: TransitionType; progress: number; fromSlide: Slide | null; direction: "left-to-right" | "top-to-bottom" };
  reveal: null | { progress: number; target: "illustration" };
};

const defaultMotion = {
  bulletSeconds: 0.42,
  bulletStaggerSeconds: 0.06,
  crossfadeSeconds: 0.48,
  pushSeconds: 0.56,
  wipeSeconds: 0.56,
  cursorMoveSeconds: 0.7,
  cursorFadeSeconds: 0.2,
  emphasisSeconds: 0.36,
  highlightSeconds: 0.4,
  revealSeconds: 1.6,
};

function progressAt(time: number, start: number, duration: number): number {
  if (duration === 0) return time >= start ? 1 : 0;
  return Math.max(0, Math.min(1, (time - start) / duration));
}

function sentenceTime(index: number, timings: Timing[]): number {
  const timing = timings.find((entry) => entry.index === index);
  if (!timing) throw new Error(`No timing found for sentence ${index}`);
  return timing.startSeconds;
}

export function createTimeline(
  scenes: SceneList,
  timings: Timing[],
  aspect: Aspect,
  transitionType: TransitionType,
  durations: Partial<typeof defaultMotion> = {},
) {
  const motion = { ...defaultMotion, ...durations };
  return {
    stateAt(time: number): SceneState {
      if (!Number.isFinite(time)) throw new Error("Timeline time must be finite");
      if (scenes.slides.length === 0) {
        return { time, aspect, slide: null, bullets: [], cursor: null, transition: null, reveal: null };
      }

      let activeIndex = 0;
      for (let index = 1; index < scenes.slides.length; index += 1) {
        if (sentenceTime(scenes.slides[index].enterAt, timings) <= time) activeIndex = index;
        else break;
      }
      const slide = scenes.slides[activeIndex];
      const startTime = sentenceTime(slide.enterAt, timings);
      const orderedBullets = slide.bullets
        .map((bullet, index) => ({ bullet, index }))
        .filter(({ bullet }) => sentenceTime(bullet.at, timings) <= time)
        .map(({ bullet, index }) => ({
          ...bullet,
          progress: progressAt(time, sentenceTime(bullet.at, timings) + index * motion.bulletStaggerSeconds, motion.bulletSeconds),
          highlightProgress: bullet.highlight ? progressAt(time, sentenceTime(bullet.at, timings), motion.highlightSeconds) : 0,
        }));

      const cursorCues = slide.cues.filter((cue) => cue.type === "cursor");
      const cursorCue = [...cursorCues].reverse().find((cue) => sentenceTime(cue.at, timings) <= time);
      let cursor: CursorState | null = null;
      if (cursorCue?.type === "cursor") {
        const cueStart = sentenceTime(cursorCue.at, timings);
        const progress = progressAt(time, cueStart, motion.cursorMoveSeconds);
        const cueIndex = cursorCues.indexOf(cursorCue);
        const previous = cueIndex > 0 ? cursorCues[cueIndex - 1] : null;
        const origin = previous?.type === "cursor" ? previous.point : [0, 0];
        cursor = {
          x: origin[0] + (cursorCue.point[0] - origin[0]) * progress,
          y: origin[1] + (cursorCue.point[1] - origin[1]) * progress,
          target: cursorCue.target,
          progress,
          opacity: progressAt(time, cueStart, motion.cursorFadeSeconds),
          emphasisProgress: progressAt(time, cueStart + motion.cursorMoveSeconds, motion.emphasisSeconds),
        };
      }

      const revealCue = [...slide.cues].reverse().find((cue) => cue.type === "reveal" && sentenceTime(cue.at, timings) <= time);
      const revealStart = revealCue ? sentenceTime(revealCue.at, timings) : 0;
      const transitionDuration = transitionType === "crossfade" ? motion.crossfadeSeconds : transitionType === "push" ? motion.pushSeconds : motion.wipeSeconds;
      const transition = activeIndex > 0 && time < startTime + transitionDuration
        ? {
            type: transitionType,
            progress: progressAt(time, startTime, transitionDuration),
            fromSlide: scenes.slides[activeIndex - 1],
            direction: aspect === "portrait" ? "top-to-bottom" as const : "left-to-right" as const,
          }
        : null;

      return {
        time,
        aspect,
        slide,
        bullets: orderedBullets,
        cursor,
        transition,
        reveal: revealCue ? { progress: progressAt(time, revealStart, motion.revealSeconds), target: "illustration" as const } : null,
      };
    },
  };
}
