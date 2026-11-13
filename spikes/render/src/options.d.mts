export declare const ARTIFACT_THEMES: readonly string[];

export interface RenderOptions {
  mode: "play" | "render" | "still";
  scenes: string;
  timings: string;
  audio?: string;
  out?: string;
  frameSeconds?: number;
  aspect: "landscape" | "portrait";
  transition: "crossfade" | "push" | "wipe";
  sound: "whoosh" | "pause";
  theme: string;
}

export declare function parseArgs(args: string[]): RenderOptions;
