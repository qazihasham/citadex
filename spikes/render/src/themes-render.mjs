import { spawn } from "node:child_process";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ARTIFACT_THEMES } from "./options.mjs";
import { getSlideStillTime } from "./still-time.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const work = "C:/Citadex/spike-work/m2";
const output = path.join(work, "themes");
const timings = path.join(work, "presenter/higgs-v3-q8_0/timings.json");
const audio = path.join(work, "presenter/higgs-v3-q8_0/presenter.wav");
const fontNames = {
  paper: "Kalam / Atkinson Hyperlegible Next", vivid: "Fredoka / Nunito", bold: "Space Grotesk / Inter",
  calm: "Plus Jakarta Sans / Inter", whiteboard: "Shantell Sans / Lexend", cozy: "Quicksand / Nunito",
  academic: "Source Serif 4 / Source Sans 3", night: "IBM Plex Sans",
};

export function parseThemeArgs(args) {
  let themes = ARTIFACT_THEMES;
  let stillOnly = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--still-only") {
      stillOnly = true;
      continue;
    }
    if (arg === "--themes" && args[index + 1] && !args[index + 1].startsWith("--")) {
      themes = args[++index].split(",").map((theme) => theme.trim());
      if (!themes.length || themes.some((theme) => !ARTIFACT_THEMES.includes(theme))) {
        throw new Error(`Unknown theme in --themes; expected ${ARTIFACT_THEMES.join(", ")}`);
      }
      continue;
    }
    throw new Error(`Unknown option: ${arg}`);
  }
  return { themes, stillOnly };
}

export function buildGallery(themes, fonts, hasFile) {
  return [
    "<!doctype html>", '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>Citadex Artifact theme comparison</title>", "</head><body>", "<h1>Artifact theme comparison</h1>",
    ...themes.map((theme) => [
      `<section><h2>${theme}</h2>`, `<p>Fonts: ${fonts[theme]}</p>`,
      `<figure><img src="${theme}/slide-2.png" alt="${theme} theme, slide 2" style="display:block;width:100%;max-width:960px;aspect-ratio:16/9;object-fit:contain"><figcaption>Slide 2 Â· WESAD</figcaption></figure>`,
      `<p><img src="${theme}/heart-mind.png" alt="Heart and mind Illustration" width="320">`,
      `<img src="${theme}/sensor.png" alt="Sensor Illustration" width="320"></p>`,
      hasFile(`${theme}.mp4`) ? `<p><a href="${theme}.mp4">${theme} MP4</a></p></section>` : "</section>",
    ].join("\n")),
    "</body></html>", "",
  ].join("\n");
}

async function main(args) {
  const { themes, stillOnly } = parseThemeArgs(args);
  const timingData = JSON.parse(await readFile(timings, "utf8"));
  for (const theme of themes) {
    const directory = path.join(output, theme);
    await mkdir(directory, { recursive: true });
    const scenesPath = path.join(directory, "scenes.json");
    const scenes = JSON.parse(await readFile(scenesPath, "utf8"));
    if (!stillOnly) {
      await run([
        "--mode", "render", "--scenes", scenesPath, "--timings", timings,
        "--audio", audio, "--aspect", "16:9", "--transition", "push", "--sound", "pause", "--theme", theme,
        "--out", path.join(output, `${theme}.mp4`),
      ]);
    }
    await run([
      "--mode", "still", "--scenes", scenesPath, "--timings", timings,
      "--aspect", "16:9", "--transition", "push", "--sound", "pause", "--theme", theme,
      "--frame", String(getSlideStillTime(scenes, timingData, 1, "push")), "--out", path.join(directory, "slide-2.png"),
    ]);
  }

  const existingVideos = new Set();
  for (const theme of themes) {
    const video = path.join(output, `${theme}.mp4`);
    try {
      await access(video);
      existingVideos.add(`${theme}.mp4`);
    } catch {}
  }
  const gallery = buildGallery(themes, fontNames, (file) => existingVideos.has(file));
  await writeFile(path.join(output, "index.html"), gallery);
  console.log(`Wrote ${path.join(output, "index.html")}`);
}

async function run(args) {
  await new Promise((resolve, reject) => {
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(process.execPath, [path.join(root, "cli.mjs"), ...args], { stdio: "inherit", env });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`Render process exited with code ${code}`)));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
