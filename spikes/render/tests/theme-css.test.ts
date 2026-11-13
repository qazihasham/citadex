import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

describe("Artifact theme CSS", () => {
  it("includes the shared and eight-theme token block exactly as specified", () => {
    const spec = readFileSync(path.join(root, "design-system/artifact-themes/tokens.css.md"), "utf8");
    const renderCss = readFileSync(path.join(root, "spikes/render/src/style.css"), "utf8");
    const tokenCss = spec.match(/```css\r?\n([\s\S]*?)\r?\n```/)?.[1];
    const renderTokenCss = renderCss.match(/\/\* Artifact themes:[\s\S]*?(?=\r?\n\* \{ box-sizing)/)?.[0];
    expect(tokenCss).toBeDefined();
    expect(renderTokenCss).toBe(tokenCss);
  });
});
