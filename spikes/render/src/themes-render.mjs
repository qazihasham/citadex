import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ARTIFACT_THEMES } from "./options.mjs";
import { getSlideStillTime } from "./still-time.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const work = "C:/Citadex/spike-work/m2";
const output = path.join(work, "themes");
const timings = path.join(work, "presenter/higgs-v3-q8_0/timings.json");
const audio = path.join(work, "presenter/higgs-v3-q8_0/presenter.wav");
const timingData = JSON.parse(await readFile(timings, "utf8"));
const fontNames = {
  paper: "Kalam / Atkinson Hyperlegible Next", vivid: "Fredoka / Nunito", bold: "Space Grotesk / Inter",
  calm: "Plus Jakarta Sans / Inter", whiteboard: "Permanent Marker / Patrick Hand", cozy: "Quicksand / Nunito",
  academic: "Source Serif 4 / Source Sans 3", night: "IBM Plex Sans",
};

for (const theme of ARTIFACT_THEMES) {
  const directory = path.join(output, theme);
  await mkdir(directory, { recursive: true });
  const scenesPath = path.join(directory, "scenes.json");
  const scenes = JSON.parse(await readFile(scenesPath, "utf8"));
  await run([
    "--mode", "render", "--scenes", scenesPath, "--timings", timings,
    "--audio", audio, "--aspect", "16:9", "--transition", "push", "--sound", "pause", "--theme", theme,
    "--out", path.join(output, `${theme}.mp4`),
  ]);
  await run([
    "--mode", "still", "--scenes", scenesPath, "--timings", timings,
    "--aspect", "16:9", "--transition", "push", "--sound", "pause", "--theme", theme,
    "--frame", String(getSlideStillTime(scenes, timingData, 1, "push")), "--out", path.join(directory, "slide-2.png"),
  ]);
}

const gallery = [
  "<!doctype html>", '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
  "<title>Citadex Artifact theme comparison</title>", "</head><body>", "<h1>Artifact theme comparison</h1>",
  ...ARTIFACT_THEMES.map((theme) => [
    `<section><h2>${theme}</h2>`, `<p>Fonts: ${fontNames[theme]}</p>`,
    `<figure><img src="${theme}/slide-2.png" alt="${theme} theme, slide 2" style="display:block;width:100%;max-width:960px;aspect-ratio:16/9;object-fit:contain"><figcaption>Slide 2 · WESAD</figcaption></figure>`,
    `<p><img src="${theme}/heart-mind.png" alt="Heart and mind Illustration" width="320">`,
    `<img src="${theme}/sensor.png" alt="Sensor Illustration" width="320"></p>`,
    `<p><a href="${theme}.mp4">${theme} MP4</a></p></section>`,
  ].join("\n")),
  "</body></html>", "",
].join("\n");
await writeFile(path.join(output, "index.html"), gallery);
console.log(`Wrote ${path.join(output, "index.html")}`);

async function run(args) {
  await new Promise((resolve, reject) => {
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(process.execPath, [path.join(root, "cli.mjs"), ...args], { stdio: "inherit", env });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`Render process exited with code ${code}`)));
  });
}

