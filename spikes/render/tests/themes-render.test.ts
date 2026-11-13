import { describe, expect, it } from "vitest";
import { ARTIFACT_THEMES } from "../src/options.mjs";
import { buildGallery, parseThemeArgs } from "../src/themes-render.mjs";

describe("theme render options", () => {
  it("defaults to all eight themes and renders video", () => {
    expect(parseThemeArgs([])).toEqual({ themes: ARTIFACT_THEMES, stillOnly: false });
  });

  it("accepts a comma separated theme list and still-only mode", () => {
    expect(parseThemeArgs(["--themes", "whiteboard,night", "--still-only"])).toEqual({
      themes: ["whiteboard", "night"],
      stillOnly: true,
    });
  });

  it("rejects unknown themes and malformed options", () => {
    expect(() => parseThemeArgs(["--themes", "night,nope"])).toThrow("Unknown theme");
    expect(() => parseThemeArgs(["--still-only", "yes"])).toThrow("Unknown option");
  });
});

describe("theme gallery", () => {
  it("includes an MP4 link only when that file exists", () => {
    const html = buildGallery(["night"], { night: "IBM Plex Sans" }, (file) => file.endsWith("night.mp4"));
    expect(html).toContain('<a href="night.mp4">night MP4</a>');

    const stillOnlyHtml = buildGallery(["night"], { night: "IBM Plex Sans" }, () => false);
    expect(stillOnlyHtml).not.toContain("night.mp4");
    expect(stillOnlyHtml).toContain('src="night/slide-2.png"');
  });
});
