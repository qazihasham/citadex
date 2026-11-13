import { describe, expect, it, vi } from "vitest";
import { audioFrameCount, chooseAudioEncoderConfig, chooseVideoEncoderConfig, frameTime, trimmedRange } from "../src/render.js";

describe("trimmed render range", () => {
  it("uses the selected sentence bounds and adds the pause token tail", () => {
    const range = trimmedRange(
      [{ index: 1, startSeconds: 0, endSeconds: 2 }, { index: 9, startSeconds: 64.2, endSeconds: 65.6 }],
      { first: 1, last: 9 },
      0.3,
    );
    expect(range.startSeconds).toBe(0);
    expect(range.endSeconds).toBeCloseTo(65.9);
    expect(range.durationSeconds).toBeCloseTo(65.9);
  });
});

describe("render timing", () => {
  it("maps frame numbers to exact timeline times", () => {
    expect(frameTime(0)).toBe(0);
    expect(frameTime(1)).toBeCloseTo(1 / 30);
    expect(frameTime(1800)).toBe(60);
  });

  it("keeps audio duration aligned to the frame-aligned video duration", () => {
    expect(audioFrameCount(60, 48_000)).toBe(2_880_000);
    expect(audioFrameCount(60.01, 48_000)).toBe(2_880_000);
  });
});

describe("video encoder selection", () => {
  it("prefers a supported hardware H.264 config and falls back to software", async () => {
    const supported = vi.fn(async (config: VideoEncoderConfig) => ({ supported: config.hardwareAcceleration === "prefer-hardware" }));
    await expect(chooseVideoEncoderConfig(supported)).resolves.toMatchObject({
      path: "hardware",
      config: { codec: "avc1.640028", hardwareAcceleration: "prefer-hardware" },
    });
    supported.mockImplementation(async (config) => ({ supported: config.hardwareAcceleration === "prefer-software" }));
    await expect(chooseVideoEncoderConfig(supported)).resolves.toMatchObject({ path: "software", config: { hardwareAcceleration: "prefer-software" } });
  });

  it("reports unsupported when neither encoder path is available", async () => {
    await expect(chooseVideoEncoderConfig(async () => ({ supported: false }))).rejects.toThrow("No supported H.264 encoder");
  });
});

it("uses Chromium AAC when supported and marks the AAC fallback otherwise", async () => {
  const supported = vi.fn(async () => ({ supported: true }));
  await expect(chooseAudioEncoderConfig(supported)).resolves.toMatchObject({ path: "native", config: { codec: "mp4a.40.2" } });
  await expect(chooseAudioEncoderConfig(async () => ({ supported: false }))).resolves.toMatchObject({ path: "fallback", config: { codec: "mp4a.40.2" } });
});
