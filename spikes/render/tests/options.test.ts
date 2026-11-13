import { describe, expect, it } from "vitest";
import { parseArgs } from "../src/options.mjs";

describe("render theme option", () => {
  const base = ["--scenes", "scenes.json", "--timings", "timings.json", "--aspect", "16:9", "--transition", "push", "--sound", "pause"];

  it("defaults to paper and accepts each Artifact theme", () => {
    expect(parseArgs(base).theme).toBe("paper");
    for (const theme of ["paper", "vivid", "bold", "calm", "whiteboard", "cozy", "academic", "night"]) {
      expect(parseArgs([...base, "--theme", theme]).theme).toBe(theme);
    }
  });

  it("rejects unknown Artifact themes", () => {
    expect(() => parseArgs([...base, "--theme", "neon"])).toThrow("Usage:");
  });

  it("accepts a still-frame request for the theme comparison page", () => {
    expect(parseArgs(["--mode", "still", ...base, "--theme", "academic", "--frame", "13.8", "--out", "slide-2.png"]))
      .toMatchObject({ mode: "still", theme: "academic", frameSeconds: 13.8 });
  });
});
