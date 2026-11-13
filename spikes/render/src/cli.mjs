import { build } from "esbuild";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const options = parseArgs(process.argv.slice(2));
await readFile(options.scenes);
await readFile(options.timings);
await build({ entryPoints: [path.join(root, "renderer.ts")], bundle: true, format: "iife", platform: "browser", outfile: path.join(root, "renderer.bundle.js") });
const electronModule = await import("electron");
const executable = electronModule.default;
const child = spawn(executable, [path.join(root, "main.cjs"), "--scenes", options.scenes, "--timings", options.timings, "--aspect", options.aspect === "landscape" ? "16:9" : "9:16", "--transition", options.transition, "--sound", options.sound], { stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));

function parseArgs(args) {
  const values = new Map();
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--") || !args[index + 1]) throw new Error(`Expected a value after ${arg}`);
    values.set(arg.slice(2), args[++index]);
  }
  const aspectArg = values.get("aspect");
  const transition = values.get("transition");
  const sound = values.get("sound");
  const scenes = values.get("scenes");
  const timings = values.get("timings");
  if (!scenes || !timings || (aspectArg !== "16:9" && aspectArg !== "9:16") || (transition !== "crossfade" && transition !== "push" && transition !== "wipe") || (sound !== "whoosh" && sound !== "pause")) {
    throw new Error("Usage: npm run play -- --scenes <path> --timings <path> --aspect 16:9|9:16 --transition crossfade|push|wipe --sound whoosh|pause");
  }
  return { scenes: path.resolve(scenes), timings: path.resolve(timings), aspect: aspectArg === "16:9" ? "landscape" : "portrait", transition, sound };
}
