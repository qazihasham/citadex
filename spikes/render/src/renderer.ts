import { createTimeline, type Aspect, type Bullet, type SceneList, type SceneState, type Timing, type TransitionType, type Slide } from "./timeline.js";
import { canvasSize, columnWidths, fitImage, mapImagePoint, type Size } from "./layout.js";

declare global {
  interface Window {
    renderBridge: { load: () => Promise<{ scenes: SceneList; timings: Timing[]; aspect: Aspect; transition: TransitionType; sound: "whoosh" | "pause" }> };
  }
}

async function initialize() {
  const stage = document.querySelector<HTMLElement>("#stage")!;
  const audio = document.querySelector<HTMLAudioElement>("#presenter")!;
  const { scenes, timings, aspect, transition, sound } = await window.renderBridge.load();
  document.body.dataset.aspect = aspect;
  const styles = getComputedStyle(document.body);
  const token = (name: string) => styles.getPropertyValue(name).trim();
  const value = (name: string) => parseFloat(token(name));
  const seconds = (name: string) => value(name) / 1000;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timeline = createTimeline(scenes, timings, aspect, reducedMotion ? "crossfade" : transition, {
    bulletSeconds: seconds("--at-dur-bullet"), bulletStaggerSeconds: seconds("--at-stagger"),
    cursorMoveSeconds: reducedMotion ? 0 : seconds("--at-dur-cursor-move"),
    cursorFadeSeconds: seconds("--at-dur-cursor-fade"), emphasisSeconds: seconds("--at-dur-emphasis"),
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
    const box = fitImage(canvas, { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight });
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
    section.dataset.artifactTheme = "whiteboard";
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
      if (state.cursor && state.cursor.target === (slide.figure ? "figure" : "illustration")) {
        const point = mapImagePoint([state.cursor.x, state.cursor.y], naturalSize, { x: 0, y: 0, width: fitted.width, height: fitted.height });
        const emphasis = easeProgress(state.cursor.emphasisProgress, token("--at-ease-enter"));
        const ring = svgElement("svg");
        ring.classList.add("emphasis-ring");
        ring.setAttribute("viewBox", "0 0 120 84");
        ring.setAttribute("aria-hidden", "true");
        ring.style.left = `${point.x}px`;
        ring.style.top = `${point.y}px`;
        ring.style.opacity = emphasis > 0 ? "1" : "0";
        ring.style.transform = `translate(-50%, -50%) scale(${0.9 + emphasis * 0.1})`;
        const ellipse = svgElement("path");
        ellipse.setAttribute("d", "M 60 5 C 88 2 115 18 115 41 C 117 62 88 79 59 78 C 27 81 5 63 5 42 C 3 21 27 4 60 5 Z");
        ellipse.setAttribute("pathLength", "1");
        ellipse.style.strokeDasharray = "1";
        ellipse.style.strokeDashoffset = String(1 - emphasis);
        ring.append(ellipse);
        const cursor = svgElement("svg");
        cursor.classList.add("cursor");
        cursor.setAttribute("viewBox", "0 0 32 44");
        cursor.setAttribute("aria-hidden", "true");
        cursor.style.transform = `translate(${point.x}px, ${point.y}px)`;
        cursor.style.opacity = String(state.cursor.opacity);
        const arrow = svgElement("path");
        // The tip starts at the SVG origin, exactly at the mapped image point.
        arrow.setAttribute("d", "M 0 0 L 0 32 L 9 24 L 18 42 L 25 38 L 16 21 L 31 21 Z");
        cursor.append(arrow);
        imageBox.append(ring, cursor);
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

  function frame() {
    const state = timeline.stateAt(audio.currentTime);
    stage.replaceChildren();
    if (state.slide) {
      if (state.transition) {
        const from = state.transition.fromSlide!;
        const progress = easeProgress(state.transition.progress, token(state.transition.type === "crossfade" ? "--at-ease-fade" : "--at-ease-move"));
        renderSlide(from, {
          ...state, slide: from,
          bullets: from.bullets.filter((bullet) => timings.find((timing) => timing.index === bullet.at)!.startSeconds <= state.time)
            .map((bullet) => ({ ...bullet, progress: 1, highlightProgress: 1 })),
          cursor: null, reveal: null,
        }, 1 - progress, false);
        renderSlide(state.slide, state, progress, true);
        if (state.slide.id !== previousTransitionSlide) {
          previousTransitionSlide = state.slide.id;
          if (sound === "whoosh") playWhoosh();
          else if (!pausedForTransition) {
            pausedForTransition = true;
            audio.pause();
            window.setTimeout(() => { void audio.play(); pausedForTransition = false; }, value("--at-gap-pause"));
          }
        }
      } else {
        previousTransitionSlide = "";
        renderSlide(state.slide, state, 1, false);
      }
    }
    if (!audio.ended) requestAnimationFrame(frame);
  }

  audio.addEventListener("ended", frame, { once: true });
  audio.addEventListener("canplay", () => { void audio.play(); requestAnimationFrame(frame); }, { once: true });
  audio.src = scenes.audio ?? "";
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
