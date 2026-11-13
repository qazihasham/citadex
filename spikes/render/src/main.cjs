const { app, BrowserWindow, ipcMain, Menu } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

function argument(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

app.whenReady().then(async () => {
  const scenesPath = argument("scenes");
  const timingsPath = argument("timings");
  const aspectArgument = argument("aspect");
  const aspect = aspectArgument === "16:9" ? "landscape" : aspectArgument === "9:16" ? "portrait" : undefined;
  const transition = argument("transition");
  const sound = argument("sound");
  if (!scenesPath || !timingsPath || !aspect || !transition || !sound) throw new Error("Missing render arguments");
  Menu.setApplicationMenu(null);
  const scenes = JSON.parse(await fs.readFile(scenesPath, "utf8"));
  const timings = JSON.parse(await fs.readFile(timingsPath, "utf8"));
  const mediaUrl = (source) => source ? pathToFileURL(path.resolve(source)).href : undefined;
  scenes.audio = mediaUrl(scenes.audio);
  for (const slide of scenes.slides) {
    if (slide.illustration) slide.illustration.src = mediaUrl(slide.illustration.src);
    if (slide.figure) slide.figure.src = mediaUrl(slide.figure.src);
  }
  const window = new BrowserWindow({
    width: aspect === "landscape" ? 1280 : 720,
    height: aspect === "landscape" ? 720 : 1280,
    autoHideMenuBar: true,
    backgroundColor: "#FBFAF7",
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  ipcMain.handle("render:load", () => ({ scenes, timings, aspect, transition, sound }));
  await window.loadFile(path.join(__dirname, "index.html"));
});
