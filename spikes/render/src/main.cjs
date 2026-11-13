const { app, BrowserWindow, ipcMain, Menu } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { captureSize } = require("./capture.cjs");

function argument(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

app.whenReady().then(async () => {
  const mode = argument("mode") || "play";
  const scenesPath = argument("scenes");
  const timingsPath = argument("timings");
  const audioPath = argument("audio");
  const outputPath = argument("out");
  const frameSeconds = argument("frame");
  const aspectArgument = argument("aspect");
  const aspect = aspectArgument === "16:9" ? "landscape" : aspectArgument === "9:16" ? "portrait" : undefined;
  const transition = argument("transition");
  const sound = argument("sound");
  const theme = argument("theme") || "paper";
  if (!scenesPath || !timingsPath || !aspect || !transition || !sound || !theme || (mode === "render" && (!audioPath || !outputPath)) || (mode === "still" && (!outputPath || !Number.isFinite(Number(frameSeconds))))) throw new Error("Missing render arguments");
  Menu.setApplicationMenu(null);
  const scenes = JSON.parse(await fs.readFile(scenesPath, "utf8"));
  const timings = JSON.parse(await fs.readFile(timingsPath, "utf8"));
  const mediaUrl = (source) => source ? pathToFileURL(path.resolve(source)).href : undefined;
  scenes.audio = mediaUrl(audioPath || scenes.audio);
  for (const slide of scenes.slides) {
    if (slide.illustration) slide.illustration.src = mediaUrl(slide.illustration.src);
    if (slide.figure) slide.figure.src = mediaUrl(slide.figure.src);
  }
  const capture = captureSize(aspect);
  const window = new BrowserWindow({
    width: mode === "render" || mode === "still" ? capture.width : (aspect === "landscape" ? 1280 : 720),
    height: mode === "render" || mode === "still" ? capture.height : (aspect === "landscape" ? 720 : 1280),
    useContentSize: true,
    frame: mode !== "render",
    show: mode === "play",
    autoHideMenuBar: true,
    backgroundColor: "#FBFAF7",
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, offscreen: mode !== "play" },
  });
  if (mode === "render" || mode === "still") window.setContentSize(capture.width, capture.height);
  ipcMain.handle("render:load", () => ({ scenes, timings, aspect, transition, sound, mode, outputPath, theme }));
  let renderStarted;
  let peakCpuPercent = 0;
  let peakGpuProcessWorkingSetBytes = null;
  let metricsTimer;
  ipcMain.handle("render:start", () => {
    renderStarted = process.hrtime.bigint();
    metricsTimer = setInterval(() => {
      for (const metric of app.getAppMetrics()) {
        peakCpuPercent = Math.max(peakCpuPercent, metric.cpu?.percentCPUUsage ?? 0);
        if (metric.type === "GPU") {
          peakGpuProcessWorkingSetBytes = Math.max(peakGpuProcessWorkingSetBytes ?? 0, metric.memory.peakWorkingSetSize);
        }
      }
    }, 250);
    return true;
  });
  ipcMain.handle("render:audio-data", async () => new Uint8Array(await fs.readFile(audioPath || scenesPath)));
  ipcMain.handle("render:capture-frame", async (event, time) => {
    await event.sender.executeJavaScript(`window.renderSpike.renderAt(${Number(time)})`);
    const image = await event.sender.capturePage({ x: 0, y: 0, ...capture });
    return new Uint8Array(image.toPNG());
  });
  ipcMain.handle("render:complete", async (_event, video, details) => {
    clearInterval(metricsTimer);
    const output = Buffer.from(video);
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, output);
    const renderWallSeconds = Number(process.hrtime.bigint() - renderStarted) / 1e9;
    const videoLengthSeconds = details.videoLengthSeconds;
    const result = {
      renderWallSeconds,
      videoLengthSeconds,
      renderSecondsPerVideoMinute: renderWallSeconds / (videoLengthSeconds / 60),
      fileSizeBytes: output.byteLength,
      videoEncoderPath: details.videoEncoderPath,
      audioEncoderPath: details.audioEncoderPath,
      peakGpuProcessWorkingSetBytes,
      peakGpuUtilizationPercent: null,
      peakCpuPercent,
    };
    await fs.writeFile(outputPath.replace(/\.mp4$/i, "") + ".result.json", JSON.stringify(result, null, 2), "utf8");
    app.quit();
    return result;
  });
  ipcMain.handle("render:fail", (_event, message) => {
    clearInterval(metricsTimer);
    console.error(message);
    app.exit(1);
  });
  await window.loadFile(path.join(__dirname, "index.html"));
  if (mode === "still") {
    try {
      let ready = false;
      const deadline = Date.now() + 60_000;
      while (!ready && Date.now() < deadline) {
        ready = await window.webContents.executeJavaScript("Boolean(window.renderSpike)");
        if (!ready) await new Promise((resolve) => setTimeout(resolve, 50));
      }
      if (!ready) throw new Error("Renderer did not become ready for still capture");
      await window.webContents.executeJavaScript(`window.renderSpike.renderAt(${Number(frameSeconds)})`);
      const image = await window.webContents.capturePage({ x: 0, y: 0, ...capture });
      await fs.mkdir(path.dirname(outputPath), { recursive: true });
      await fs.writeFile(outputPath, image.toPNG());
      app.quit();
    } catch (error) {
      console.error(error.message);
      app.exit(1);
    }
  }
});
