import path from "node:path";

export const ARTIFACT_THEMES = ["paper", "vivid", "bold", "calm", "whiteboard", "cozy", "academic", "night"];

export function parseArgs(args) {
  const values = new Map();
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--") || !args[index + 1]) throw new Error(`Expected a value after ${arg}`);
    values.set(arg.slice(2), args[++index]);
  }
  const mode = values.get("mode") ?? "play";
  const aspectArg = values.get("aspect");
  const transition = values.get("transition");
  const sound = values.get("sound");
  const scenes = values.get("scenes");
  const timings = values.get("timings");
  const audio = values.get("audio");
  const out = values.get("out");
  const theme = values.get("theme") ?? "paper";
  const frame = values.get("frame");
  if ((mode !== "play" && mode !== "render" && mode !== "still") || !scenes || !timings || (mode === "render" && (!audio || !out)) || (mode === "still" && (!out || !frame || !Number.isFinite(Number(frame)))) || (aspectArg !== "16:9" && aspectArg !== "9:16") || (transition !== "crossfade" && transition !== "push" && transition !== "wipe") || (sound !== "whoosh" && sound !== "pause") || !ARTIFACT_THEMES.includes(theme)) {
    throw new Error(`Usage: npm run ${mode} -- --scenes <path> --timings <path> --audio <wav> --aspect 16:9|9:16 --transition crossfade|push|wipe --sound whoosh|pause --theme <${ARTIFACT_THEMES.join("|")}>${mode === "render" ? " --out <file.mp4>" : ""}`);
  }
  return { mode, scenes: path.resolve(scenes), timings: path.resolve(timings), audio: audio ? path.resolve(audio) : undefined, out: out ? path.resolve(out) : undefined, frameSeconds: frame ? Number(frame) : undefined, aspect: aspectArg === "16:9" ? "landscape" : "portrait", transition, sound, theme };
}
