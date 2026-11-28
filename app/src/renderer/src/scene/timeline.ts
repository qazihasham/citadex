import type { DeckBullet, DeckCitation, DeckSlide } from '../../../shared/deck';
import { codeRangeBox, type CodeLineRange } from './code';

export type Aspect = "landscape" | "portrait";
export type TransitionType = "crossfade" | "push" | "wipe";
export type CueTarget = "illustration" | "figure" | "code";
export type Timing = { index: number; startSeconds: number; endSeconds: number };
/** `highlightAt` lets a highlighter cue start at its own sentence instead of the sentence that revealed the bullet. */
export type Bullet = Omit<DeckBullet, 'id' | 'subBullets'> & { id?: string; at: number; highlightAt?: number; subBullets?: DeckBullet['subBullets'] };
export type LaserCue = { at: number; type: "laser" | "cursor" } & (
  | { target: "illustration" | "figure"; point: [number, number]; box?: [number, number, number, number] }
  | { target: "illustration" | "figure"; point?: [number, number]; box: [number, number, number, number] }
  | { target: "code"; lineRange?: CodeLineRange }
);
/** One quick mark on a text span: the laser dot, the ring and the highlighter band are separate cues, used together or alone. */
export type SpanCue = { at: number; type: "laser" | "emphasis" | "highlight"; target: "span"; spanId: string };
export type Cue =
  | LaserCue
  | SpanCue
  | { at: number; type: "highlight"; target: "code"; lineRange: CodeLineRange | null }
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
  /** Reveal times for layout Targets other than bullets, by span id; undefined shows everything. */
  parts?: Array<{ spanId: string; at: number }>;
  citations?: DeckCitation[];
  layoutData?: DeckSlide;
};
export type SceneList = { audio?: string; timings?: string; sentences?: { first: number; last: number }; showCitations?: boolean; showLaser?: boolean; slides: Slide[] };
export type LaserState = {
  x: number; y: number; target: CueTarget; progress: number;
  origin: [number, number]; point: [number, number];
  opacity: number; emphasisProgress: number; emphasisOpacity: number;
  box?: [number, number, number, number];
};
export type SpanPointerState = { spanId: string; type: "laser" | "emphasis" | "highlight"; progress: number; opacity: number };
export type SceneState = {
  time: number;
  aspect: Aspect;
  slide: Slide | null;
  bullets: Array<Bullet & { progress: number; highlightProgress: number }>;
  laser: LaserState | null;
  transition: null | { type: TransitionType; progress: number; fromSlide: Slide | null; direction: "left-to-right" | "top-to-bottom" };
  reveal: null | { progress: number; target: "illustration" };
  numberProgress?: number;
  parts?: Array<{ spanId: string; progress: number }>;
  spanPointers?: SpanPointerState[];
  /** False hides citation markers on slide text; the Sources slide and credits always show. */
  showCitations?: boolean;
  /** False hides the laser dot (span points and the code pointer's dot); the ring and the highlighter still show. */
  showLaser?: boolean;
  codeHighlight?: null | { lineRange: CodeLineRange; progress: number };
};

const defaultMotion = {
  bulletSeconds: 0.28,
  bulletStaggerSeconds: 0.06,
  crossfadeSeconds: 0.3,
  pushSeconds: 0.34,
  wipeSeconds: 0.34,
  laserMoveSeconds: 0.45,
  laserFadeSeconds: 0.15,
  emphasisSeconds: 0.26,
  emphasisHoldSeconds: 0.9,
  emphasisOutSeconds: 0.18,
  highlightSeconds: 0.4,
  revealSeconds: 0.9,
};

type PositionedLaserCue = { at: number; target: CueTarget; point?: [number, number]; box?: [number, number, number, number] };

function laserPoint(cue: PositionedLaserCue): [number, number] {
  if (cue.point) return cue.point;
  const box = cue.box!;
  return [box[0] + box[2] / 2, box[1] + box[3] / 2];
}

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
  const showLaser = scenes.showLaser ?? true;
  return {
    stateAt(time: number): SceneState {
      if (!Number.isFinite(time)) throw new Error("Timeline time must be finite");
      if (scenes.slides.length === 0) {
        return { time, aspect, slide: null, bullets: [], laser: null, transition: null, reveal: null, numberProgress: 1, codeHighlight: null, spanPointers: [], showCitations: scenes.showCitations ?? true, showLaser: scenes.showLaser ?? true };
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
          highlightProgress: bullet.highlight ? progressAt(time, sentenceTime(bullet.highlightAt ?? bullet.at, timings), motion.highlightSeconds) : 0,
        }));

      const laserCues = slide.cues.filter((cue): cue is LaserCue => (cue.type === "laser" || cue.type === "cursor") && cue.target !== "span")
        .flatMap((cue): PositionedLaserCue[] => {
          if (cue.target !== 'code') return [cue];
          if (slide.layoutData?.layout !== 'Code') return [];
          const box = codeRangeBox(slide.layoutData.lineNumbers, cue.lineRange);
          return box ? [{ ...cue, box }] : [];
        });
      const laserCue = [...laserCues].reverse().find((cue) => sentenceTime(cue.at, timings) <= time);
      let laser: LaserState | null = null;
      if (laserCue) {
        const cueStart = sentenceTime(laserCue.at, timings);
        const emphasisStart = cueStart + motion.laserMoveSeconds;
        const fadeStart = cueStart + (motion.laserMoveSeconds + motion.emphasisSeconds + motion.emphasisHoldSeconds);
        const cueEnd = cueStart + (motion.laserMoveSeconds + motion.emphasisSeconds + motion.emphasisHoldSeconds + motion.emphasisOutSeconds);
        const fade = 1 - progressAt(time, fadeStart, motion.emphasisOutSeconds);
        const progress = progressAt(time, cueStart, motion.laserMoveSeconds);
        const cueIndex = laserCues.indexOf(laserCue);
        const origin: [number, number] = cueIndex > 0 ? laserPoint(laserCues[cueIndex - 1]) : [0, 0];
        const point = laserPoint(laserCue);
        laser = time < cueEnd ? {
          x: origin[0] + (point[0] - origin[0]) * progress,
          y: origin[1] + (point[1] - origin[1]) * progress,
          target: laserCue.target,
          origin, point,
          progress,
          opacity: progressAt(time, cueStart, motion.laserFadeSeconds) * fade,
          emphasisProgress: progressAt(time, emphasisStart, motion.emphasisSeconds),
          emphasisOpacity: time >= emphasisStart ? fade : 0,
          box: laserCue.box,
        } : null;
      }

      const partGroups = new Map<number, number>();
      const parts = slide.parts?.map((part) => {
        const rank = partGroups.get(part.at) ?? 0;
        partGroups.set(part.at, rank + 1);
        return { spanId: part.spanId, progress: progressAt(time, sentenceTime(part.at, timings) + rank * motion.bulletStaggerSeconds, motion.bulletSeconds) };
      });
      // A span point is quick: it appears, holds briefly, then fades out fast, so marks never stay over what they mark.
      const spanPointers = slide.cues.filter((cue): cue is SpanCue => cue.target === "span" && (cue.type !== "laser" || showLaser)).flatMap((cue): SpanPointerState[] => {
        const start = sentenceTime(cue.at, timings);
        const fadeStart = start + motion.emphasisSeconds + motion.emphasisHoldSeconds;
        if (time < start || time >= fadeStart + motion.emphasisOutSeconds) return [];
        const progress = progressAt(time, start, cue.type === "laser" ? motion.laserFadeSeconds : cue.type === "highlight" ? motion.highlightSeconds : motion.emphasisSeconds);
        const fade = 1 - progressAt(time, fadeStart, motion.emphasisOutSeconds);
        return [{ spanId: cue.spanId, type: cue.type, progress, opacity: (cue.type === "laser" ? progress : 1) * fade }];
      });

      const revealCue = [...slide.cues].reverse().find((cue) => cue.type === "reveal" && sentenceTime(cue.at, timings) <= time);
      const highlightCue = [...slide.cues].reverse().find((cue): cue is Extract<Cue, { type: 'highlight'; target: 'code' }> => cue.type === 'highlight' && cue.target === 'code' && sentenceTime(cue.at, timings) <= time);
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
        laser,
        codeHighlight: slide.layoutData?.layout === 'Code' && highlightCue?.lineRange
          ? { lineRange: highlightCue.lineRange, progress: progressAt(time, sentenceTime(highlightCue.at, timings), motion.highlightSeconds) } : null,
        transition,
        parts,
        spanPointers,
        showCitations: scenes.showCitations ?? true,
        showLaser,
        reveal: revealCue ? { progress: progressAt(time, revealStart, motion.revealSeconds), target: "illustration" as const } : null,
        numberProgress: slide.layoutData?.layout === 'Big number' || slide.layoutData?.layout === 'Number row'
          ? progressAt(time, startTime, motion.emphasisSeconds) : 1,
      };
    },
  };
}
