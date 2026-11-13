import { build } from "esbuild";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const options = parseArgs(process.argv.slice(2));
await Promise.all([options.scenes, options.timings, options.audio].filter(Boolean).map((file) => readFile(file)));
await build({ entryPoints: [path.join(root, "renderer.ts")], bundle: true, format: "iife", platform: "browser", outfile: path.join(root, "renderer.bundle.js") });
const electronModule = await import("electron");
const executable = electronModule.default;
const args = [path.join(root, "main.cjs"), "--mode", options.mode, "--scenes", options.scenes, "--timings", options.timings];
if (options.audio) args.push("--audio", options.audio);
args.push("--aspect", options.aspect === "landscape" ? "16:9" : "9:16", "--transition", options.transition, "--sound", options.sound);
if (options.out) args.push("--out", options.out);
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(executable, args, { stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 0));

function parseArgs(args) {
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
  if ((mode !== "play" && mode !== "render") || !scenes || !timings || (mode === "render" && (!audio || !out)) || (aspectArg !== "16:9" && aspectArg !== "9:16") || (transition !== "crossfade" && transition !== "push" && transition !== "wipe") || (sound !== "whoosh" && sound !== "pause")) {
    throw new Error(`Usage: npm run ${mode} -- --scenes <path> --timings <path> --audio <wav> --aspect 16:9|9:16 --transition crossfade|push|wipe --sound whoosh|pause${mode === "render" ? " --out <file.mp4>" : ""}`);
  }
  return { mode, scenes: path.resolve(scenes), timings: path.resolve(timings), audio: audio ? path.resolve(audio) : undefined, out: out ? path.resolve(out) : undefined, aspect: aspectArg === "16:9" ? "landscape" : "portrait", transition, sound };
}
