import { createTimeline, type Aspect, type Bullet, type SceneList, type SceneState, type Timing, type TransitionType, type Slide } from "./timeline.js";
import { canvasSize, columnWidths, emphasisRingGeometry, fitImage, mapImagePoint, type Size } from "./layout.js";
import { audioFrameCount, chooseAudioEncoderConfig, chooseVideoEncoderConfig, frameTime, trimmedRange } from "./render.js";
import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output } from "mediabunny";

declare global {
  interface Window {
    renderBridge: {
      load: () => Promise<{ scenes: SceneList; timings: Timing[]; aspect: Aspect; transition: TransitionType; sound: "whoosh" | "pause"; mode: "play" | "render" | "still"; outputPath?: string; theme: string }>;
      start: () => Promise<boolean>;
      captureFrame: (time: number) => Promise<Uint8Array>;
      readAudio: () => Promise<Uint8Array>;
      complete: (video: ArrayBuffer, details: { videoLengthSeconds: number; videoEncoderPath: string; audioEncoderPath: string }) => Promise<unknown>;
      fail: (message: string) => Promise<unknown>;
    };
    renderSpike: { renderAt: (time: number) => Promise<void> };
  }
}

async function initialize() {
  const stage = document.querySelector<HTMLElement>("#stage")!;
  const audio = document.querySelector<HTMLAudioElement>("#presenter")!;
  const { scenes, timings, aspect, transition, sound, mode, theme } = await window.renderBridge.load();
  document.body.dataset.artifactTheme = theme;
  document.body.dataset.aspect = aspect;
  const styles = getComputedStyle(document.body);
  const token = (name: string) => styles.getPropertyValue(name).trim();
  const value = (name: string) => parseFloat(token(name));
  const seconds = (name: string) => value(name) / 1000;
  const range = trimmedRange(timings, scenes.sentences, seconds("--at-gap-pause"));
  const reducedMotion = mode === "play" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timeline = createTimeline(scenes, timings, aspect, reducedMotion ? "crossfade" : transition, {
    bulletSeconds: seconds("--at-dur-bullet"), bulletStaggerSeconds: seconds("--at-stagger"),
    laserMoveSeconds: reducedMotion ? 0 : seconds("--at-dur-laser-move"),
    laserFadeSeconds: seconds("--at-dur-laser-fade"), emphasisSeconds: seconds("--at-dur-emphasis"),
    emphasisHoldSeconds: seconds("--at-dur-emphasis-hold"), emphasisOutSeconds: seconds("--at-dur-emphasis-out"),
    highlightSeconds: seconds("--at-dur-highlight"), crossfadeSeconds: seconds("--at-dur-crossfade"),
    pushSeconds: seconds("--at-dur-push"), wipeSeconds: seconds("--at-dur-wipe"), revealSeconds: seconds("--at-dur-reveal"),
  });
  const canvas = canvasSize(aspect);
  const safeWidth = canvas.width - value("--at-safe-x") * 2;
  const safeHeight = canvas.height - value("--at-safe-y") * 2;
  const gap = value("--at-gap-column");
  stage.style.width = `${canvas.width}px`;
  stage.style.height = `${canvas.height}px`;
  function fitCanvas() {
    const box = mode === "render" ? { x: 0, y: 0, ...canvas }
      : fitImage(canvas, { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight });
    stage.style.left = `${box.x}px`;
    stage.style.top = `${box.y}px`;
    stage.style.transform = `scale(${box.width / canvas.width})`;
  }
  window.addEventListener("resize", fitCanvas);
  fitCanvas();

  const imageSizes = new Map<string, Size>();
  await Promise.all(scenes.slides.map(async (slide) => {
    const media = slide.illustration ?? slide.figure;
    if (!media || imageSizes.has(media.src)) return;
    const image = new Image();
    image.src = media.src;
    await image.decode();
    imageSizes.set(media.src, { width: image.naturalWidth, height: image.naturalHeight });
  }));
  await Promise.all([
    document.fonts.load(`${token("--at-weight-title")} ${token("--at-text-title")} ${token("--at-font-display")}`),
    document.fonts.load(`${token("--at-weight-body")} ${token("--at-text-bullet")} ${token("--at-font-body")}`),
    document.fonts.load(`${token("--at-weight-strong")} ${token("--at-text-bullet")} ${token("--at-font-body")}`),
  ]);

  function renderSlide(slide: Slide, state: SceneState, opacity: number, entering: boolean) {
    const section = document.createElement("section");
    const media = slide.illustration ?? slide.figure;
    section.className = `scene${media ? " has-media" : ""}`;
    section.dataset.artifactTheme = theme;
    section.dataset.aspect = aspect;
    section.setAttribute("aria-label", slide.title);
    section.style.opacity = String(opacity);
    const columns = columnWidths(safeWidth, gap, Boolean(media));
    if (aspect === "landscape") section.style.gridTemplateColumns = media ? `${columns.text}px ${columns.media}px` : `${columns.text}px`;
    if (entering && state.transition) {
      const progress = easeProgress(state.transition.progress, token(state.transition.type === "crossfade" ? "--at-ease-fade" : "--at-ease-move"));
      if (state.transition.type === "push") section.style.transform = `translateX(${(1 - progress) * (aspect === "portrait" ? 8 : -8)}%)`;
      if (state.transition.type === "wipe") section.style.clipPath = aspect === "portrait"
        ? `inset(0 0 ${(1 - progress) * 100}% 0)` : `inset(0 ${(1 - progress) * 100}% 0 0)`;
    }
    const copy = document.createElement("div");
    copy.className = "copy";
    const heading = document.createElement("header");
    heading.className = "heading";
    if (slide.kicker) {
      const kicker = document.createElement("p");
      kicker.className = "kicker";
      kicker.textContent = slide.kicker;
      heading.append(kicker);
    }
    const title = document.createElement("h2");
    title.textContent = slide.title;
    heading.append(title);
    copy.append(heading);
    const list = document.createElement("ul");
    list.className = "bullets";
    // Reserve bullet rows so cue entrances cannot move the title or media.
    for (const bullet of aspect === "portrait" ? slide.bullets.slice(0, 3) : slide.bullets) {
      const visible = state.bullets.find((entry) => entry.text === bullet.text && entry.at === bullet.at);
      const progress = easeProgress(visible?.progress ?? 0, token("--at-ease-enter"));
      const item = document.createElement("li");
      item.style.opacity = String(progress);
      item.setAttribute("aria-hidden", String(!visible));
      item.style.transform = reducedMotion ? "none" : `translateY(calc(var(--at-gap-title) / 3 * ${1 - progress}))`;
      appendBulletText(item, bullet, easeProgress(visible?.highlightProgress ?? 0, token("--at-ease-enter")));
      list.append(item);
    }
    copy.append(list);
    section.append(copy);

    let mediaFrame: HTMLElement | undefined;
    let imageBox: HTMLElement | undefined;
    let credit: HTMLElement | undefined;
    if (media) {
      mediaFrame = document.createElement("div");
      mediaFrame.className = `media${slide.figure ? " figure" : " illustration"}`;
      imageBox = document.createElement("div");
      imageBox.className = "image-box";
      const image = document.createElement("img");
      image.src = media.src;
      image.alt = slide.figure?.credit ?? media.alt;
      imageBox.append(image);
      mediaFrame.append(imageBox);
      if (slide.figure) {
        credit = document.createElement("div");
        credit.className = "credit";
        credit.textContent = slide.figure.credit;
        mediaFrame.append(credit);
      }
      if (slide.illustration && state.reveal && !reducedMotion) {
        const reveal = easeProgress(state.reveal.progress, token("--at-ease-move")) * 100;
        image.style.clipPath = aspect === "portrait" ? `inset(0 0 ${100 - reveal}% 0)` : `inset(0 ${100 - reveal}% 0 0)`;
      }
      section.append(mediaFrame);
    }
    stage.append(section);

    if (media && mediaFrame && imageBox) {
      const naturalSize = imageSizes.get(media.src)!;
      const maxWidth = aspect === "landscape" ? columns.media : safeWidth;
      const availableHeight = aspect === "landscape" ? safeHeight
        : safeHeight - heading.offsetHeight - list.offsetHeight - value("--at-gap-title") - gap;
      mediaFrame.style.width = `${maxWidth}px`;
      let fitted = fitImage(naturalSize, { x: 0, y: 0, width: maxWidth, height: Math.max(0, availableHeight) });
      // Re-measure wrapped credits at the fitted width, keeping the entire frame in the safe area.
      for (let pass = 0; pass < 3; pass += 1) {
        const border = parseFloat(getComputedStyle(mediaFrame).borderLeftWidth) || 0;
        fitted = fitImage(naturalSize, {
          x: 0, y: 0, width: maxWidth - border * 2,
          height: Math.max(0, availableHeight - (credit?.offsetHeight ?? 0) - border * 2),
        });
        mediaFrame.style.width = `${fitted.width + border * 2}px`;
        imageBox.style.width = `${fitted.width}px`;
        imageBox.style.height = `${fitted.height}px`;
      }
      if (state.laser && state.laser.target === (slide.figure ? "figure" : "illustration")) {
        const laser = state.laser;
        const travel = easeProgress(laser.progress, token("--at-ease-move"));
        const viewport = { x: 0, y: 0, width: fitted.width, height: fitted.height };
        const point = mapImagePoint([
          laser.origin[0] + (laser.point[0] - laser.origin[0]) * travel,
          laser.origin[1] + (laser.point[1] - laser.origin[1]) * travel,
        ], naturalSize, viewport);
        const geometry = emphasisRingGeometry(laser.box ?? [laser.point[0], laser.point[1], 0, 0], naturalSize, viewport,
          value("--at-emphasis-size"), value("--at-emphasis-clearance"), value("--at-stroke"));
        const emphasis = easeProgress(laser.emphasisProgress, token("--at-ease-enter"));
        const ring = svgElement("svg");
        ring.classList.add("emphasis-ring");
        ring.setAttribute("viewBox", "-1 -1 2 2");
        ring.setAttribute("preserveAspectRatio", "none");
        ring.setAttribute("aria-hidden", "true");
        ring.style.left = `${geometry.x}px`;
        ring.style.top = `${geometry.y}px`;
        ring.style.width = `${geometry.width}px`;
        ring.style.height = `${geometry.height}px`;
        ring.style.opacity = String(laser.emphasisOpacity);
        ring.style.transform = `translate(-50%, -50%) scale(${0.9 + emphasis * 0.1})`;
        const ellipse = svgElement("path");
        // Slightly uneven outward control points keep the hand-drawn line outside
        // the circumscribed ellipse used by the geometry calculation.
        ellipse.setAttribute("d", "M 0 -1 C .58 -1 1 -.56 1 0 C 1 .57 .59 1 0 1 C -.56 1 -1 .58 -1 0 C -1 -.59 -.57 -1 0 -1 Z");
        ellipse.setAttribute("vector-effect", "non-scaling-stroke");
        ellipse.setAttribute("pathLength", "1");
        ellipse.style.strokeDasharray = "1";
        ellipse.style.strokeDashoffset = String(1 - emphasis);
        ring.append(ellipse);
        const pointer = document.createElement("span");
        pointer.className = "laser-pointer";
        pointer.setAttribute("aria-hidden", "true");
        pointer.style.left = `${point.x}px`;
        pointer.style.top = `${point.y}px`;
        pointer.style.opacity = String(laser.opacity);
        imageBox.append(ring, pointer);
      }
    }
  }

  let previousTransitionSlide = "";
  let pausedForTransition = false;
  let audioContext: AudioContext | undefined;
  function playWhoosh() {
    audioContext ??= new AudioContext();
    const duration = seconds("--at-dur-whoosh");
    const gainDb = value("--at-whoosh-gain");
    const buffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * duration), audioContext.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < channel.length; index += 1) channel[index] = Math.random() * 2 - 1;
    const source = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const gain = audioContext.createGain();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(450, audioContext.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2800, audioContext.currentTime + duration);
    gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
    gain.gain.linearRampToValueAtTime(10 ** (gainDb / 20), audioContext.currentTime + duration * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + duration);
    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(audioContext.destination);
    source.start();
  }

  function renderAt(time: number, playTransitionSound = false) {
    const state = timeline.stateAt(time);
    stage.replaceChildren();
    if (state.slide) {
      if (state.transition) {
        const from = state.transition.fromSlide!;
        const progress = easeProgress(state.transition.progress, token(state.transition.type === "crossfade" ? "--at-ease-fade" : "--at-ease-move"));
        renderSlide(from, {
          ...state, slide: from,
          bullets: from.bullets.filter((bullet) => timings.find((timing) => timing.index === bullet.at)!.startSeconds <= state.time)
            .map((bullet) => ({ ...bullet, progress: 1, highlightProgress: 1 })),
          laser: null, reveal: null,
        }, 1 - progress, false);
        renderSlide(state.slide, state, progress, true);
        if (playTransitionSound && state.slide.id !== previousTransitionSlide) {
          previousTransitionSlide = state.slide.id;
          if (sound === "whoosh") playWhoosh();
          else if (!pausedForTransition) {
            pausedForTransition = true;
            audio.pause();
            window.setTimeout(() => {
              if (audio.currentTime < range.endSeconds) void audio.play();
              pausedForTransition = false;
            }, value("--at-gap-pause"));
          }
        }
      } else {
        previousTransitionSlide = "";
        renderSlide(state.slide, state, 1, false);
      }
    }
  }

  window.renderSpike = { renderAt: async (time) => {
    renderAt(time);
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  } };
  if (mode === "still") return;
  audio.src = scenes.audio ?? "";
  if (mode === "render") {
    try { await renderVideo(aspect, timings, scenes, transition, sound, canvas, range, value("--at-whoosh-gain"), seconds("--at-dur-whoosh"), seconds("--at-gap-pause")); }
    catch (error) { await window.renderBridge.fail(error instanceof Error ? error.stack ?? error.message : String(error)); }
    return;
  }
  function frame() {
    renderAt(Math.min(audio.currentTime, range.endSeconds), true);
    if (!audio.ended && audio.currentTime < range.endSeconds) requestAnimationFrame(frame);
    else if (audio.currentTime >= range.endSeconds) audio.pause();
  }
  audio.addEventListener("ended", frame, { once: true });
  audio.addEventListener("canplay", () => {
    audio.currentTime = range.startSeconds;
    void audio.play();
    requestAnimationFrame(frame);
  }, { once: true });
}

async function renderVideo(
  aspect: Aspect,
  timings: Timing[],
  scenes: SceneList,
  transition: TransitionType,
  sound: "whoosh" | "pause",
  dimensions: { width: number; height: number },
  range: { startSeconds: number; endSeconds: number; durationSeconds: number },
  whooshGainDb: number,
  whooshSeconds: number,
  pauseSeconds: number,
) {
  if (!scenes.audio) throw new Error("Render needs a Presenter WAV");
  const sampleRate = 48_000;
  const decodedContext = new AudioContext({ sampleRate });
  const audioBytes = await window.renderBridge.readAudio();
  const decoded = await decodedContext.decodeAudioData(audioBytes.buffer.slice(audioBytes.byteOffset, audioBytes.byteOffset + audioBytes.byteLength));
  await decodedContext.close();
  const sampleCount = audioFrameCount(range.durationSeconds, sampleRate);
  const videoLengthSeconds = sampleCount / sampleRate;
  const offline = new OfflineAudioContext(2, sampleCount, sampleRate);
  const voice = offline.createBufferSource();
  voice.buffer = decoded;
  const voiceGain = offline.createGain();
  voice.connect(voiceGain).connect(offline.destination);
  if (range.startSeconds < decoded.duration) {
    voice.start(0, range.startSeconds, Math.min(decoded.duration - range.startSeconds, videoLengthSeconds));
  }
  for (const slide of scenes.slides.slice(1)) {
    const absoluteAt = timings.find((timing) => timing.index === slide.enterAt)?.startSeconds;
    if (absoluteAt === undefined || absoluteAt < range.startSeconds || absoluteAt >= range.endSeconds) continue;
    const at = absoluteAt - range.startSeconds;
    if (sound === "pause") {
      voiceGain.gain.setValueAtTime(1, at);
      voiceGain.gain.setValueAtTime(0, at + pauseSeconds);
      voiceGain.gain.setValueAtTime(1, at + pauseSeconds + 0.001);
    } else addWhoosh(offline, at, whooshSeconds, whooshGainDb);
  }
  const mixedAudio = await offline.startRendering();

  const videoChoice = await chooseVideoEncoderConfig((config) => VideoEncoder.isConfigSupported(config), dimensions.width, dimensions.height);
  const audioChoice = await chooseAudioEncoderConfig((config) => AudioEncoder.isConfigSupported(config));
  let audioEncoderPath: string = audioChoice.path;
  if (audioChoice.path === "fallback") {
    const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
    registerAacEncoder();
    audioEncoderPath = "aac-encoder (libavcodec LGPL)";
  }
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const canvas = document.createElement("canvas");
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const video = new CanvasSource(canvas, {
    codec: "avc",
    fullCodecString: videoChoice.config.codec,
    bitrate: videoChoice.config.bitrate,
    hardwareAcceleration: videoChoice.config.hardwareAcceleration,
    transform: { frameRate: 30 },
  });
  const audioSource = new AudioBufferSource({ codec: "aac", bitrate: 192_000, transform: { sampleRate, numberOfChannels: 2 } });
  output.addVideoTrack(video);
  output.addAudioTrack(audioSource);
  await output.start();
  await window.renderBridge.start();
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the video canvas context");
  const frameCount = Math.round(videoLengthSeconds * 30);
  for (let frame = 0; frame < frameCount; frame += 1) {
    const time = frameTime(frame);
    const png = await window.renderBridge.captureFrame(range.startSeconds + time);
    const bitmap = await createImageBitmap(new Blob([png], { type: "image/png" }));
    if (bitmap.width * dimensions.height !== bitmap.height * dimensions.width) {
      const captured = `${bitmap.width}x${bitmap.height}`;
      bitmap.close();
      throw new Error(`Capture ${captured} does not match output aspect ${dimensions.width}x${dimensions.height}`);
    }
    context.drawImage(bitmap, 0, 0, dimensions.width, dimensions.height);
    bitmap.close();
    await video.add(time, 1 / 30);
  }
  await audioSource.add(mixedAudio);
  await output.finalize();
  if (!target.buffer) throw new Error("Mediabunny produced no MP4 buffer");
  await window.renderBridge.complete(target.buffer, {
    videoLengthSeconds,
    videoEncoderPath: videoChoice.path,
    audioEncoderPath,
  });
}

function addWhoosh(context: OfflineAudioContext, start: number, duration: number, gainDb: number) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let index = 0; index < channel.length; index += 1) channel[index] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(450, start);
  filter.frequency.exponentialRampToValueAtTime(2800, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(10 ** (gainDb / 20), start + duration * 0.45);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.buffer = buffer;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(start);
}

function svgElement<K extends keyof SVGElementTagNameMap>(name: K): SVGElementTagNameMap[K] {
  return document.createElementNS("http://www.w3.org/2000/svg", name);
}

function appendBulletText(item: HTMLElement, bullet: Bullet, progress: number) {
  const highlightIndex = bullet.highlight ? bullet.text.indexOf(bullet.highlight) : -1;
  if (!bullet.highlight || highlightIndex < 0) {
    appendStrongText(item, bullet.text, bullet.strong ?? []);
    return;
  }
  appendStrongText(item, bullet.text.slice(0, highlightIndex), bullet.strong ?? []);
  const highlight = document.createElement("span");
  highlight.className = "highlight";
  const sweep = document.createElement("span");
  sweep.className = "highlight-sweep";
  sweep.setAttribute("aria-hidden", "true");
  sweep.style.clipPath = `inset(0 ${(1 - progress) * 100}% 0 0)`;
  const text = document.createElement("span");
  text.className = "highlight-text";
  appendStrongText(text, bullet.highlight, bullet.strong ?? []);
  highlight.append(sweep, text);
  item.append(highlight);
  appendStrongText(item, bullet.text.slice(highlightIndex + bullet.highlight.length), bullet.strong ?? []);
}

function appendStrongText(element: HTMLElement, text: string, strongTexts: string[]) {
  if (strongTexts.length === 0) { element.append(document.createTextNode(text)); return; }
  const pattern = new RegExp(`(${strongTexts.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");
  for (const fragment of text.split(pattern)) {
    if (strongTexts.includes(fragment)) {
      const strong = document.createElement("strong");
      strong.textContent = fragment;
      element.append(strong);
    } else element.append(document.createTextNode(fragment));
  }
}

/** Evaluate CSS easing tokens from absolute timeline progress, without animation timers. */
function easeProgress(progress: number, css: string) {
  if (progress <= 0 || progress >= 1) return progress;
  const controls = css === "ease" ? [0.25, 0.1, 0.25, 1] : css.match(/-?(?:\d*\.)?\d+/g)?.map(Number);
  if (!controls || controls.length !== 4) return progress;
  const [x1, y1, x2, y2] = controls;
  const coordinate = (t: number, first: number, second: number) => 3 * (1 - t) ** 2 * t * first + 3 * (1 - t) * t ** 2 * second + t ** 3;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2;
    if (coordinate(middle, x1, x2) < progress) low = middle;
    else high = middle;
  }
  return coordinate((low + high) / 2, y1, y2);
}

void initialize();
