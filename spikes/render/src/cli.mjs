import { build } from "esbuild";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "./options.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const options = parseArgs(process.argv.slice(2));
await Promise.all([options.scenes, options.timings, options.audio].filter(Boolean).map((file) => readFile(file)));
await build({ entryPoints: [path.join(root, "renderer.ts")], bundle: true, format: "iife", platform: "browser", outfile: path.join(root, "renderer.bundle.js") });
const electronModule = await import("electron");
const executable = electronModule.default;
const args = [path.join(root, "main.cjs"), "--mode", options.mode, "--scenes", options.scenes, "--timings", options.timings];
if (options.audio) args.push("--audio", options.audio);
args.push("--aspect", options.aspect === "landscape" ? "16:9" : "9:16", "--transition", options.transition, "--sound", options.sound);
args.push("--theme", options.theme);
if (options.frameSeconds !== undefined) args.push("--frame", String(options.frameSeconds));
if (options.out) args.push("--out", options.out);
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(executable, args, { stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 0));

