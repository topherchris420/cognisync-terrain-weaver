import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");
const identity = read("public/brand.css");

function token(name: string) {
  const value = identity.match(new RegExp(`--mn-${name}: (#[0-9a-f]{6});`))?.[1];
  if (!value) throw new Error(`Missing identity token: ${name}`);
  return value;
}

function luminance(hex: string) {
  const channels = hex.slice(1).match(/../g)!.map((v) => {
    const s = parseInt(v, 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

describe("shared editorial identity", () => {
  it("uses one local palette and licensed typeface on each first-party entry page", () => {
    expect(read("index.html")).toContain('href="/brand.css"');
    for (const page of ["public/open-cities/index.html", "public/film/index.html"]) {
      expect(read(page)).toContain('href="../brand.css"');
    }
    for (const font of ["overpass.woff2", "overpass-mono.woff2"]) {
      expect(identity).toContain(`./fonts/${font}`);
      expect(existsSync(`public/fonts/${font}`)).toBe(true);
    }
    expect(read("public/fonts/OFL.txt")).toContain("SIL OPEN FONT LICENSE");
  });

  it("has readable text and action-token pairs on ink and paper", () => {
    for (const [fg, bg] of [
      ["white", "ink"],
      ["muted", "surface"],
      ["subtle", "ink"],
      ["action", "ink"],
      ["ink", "action"],
      ["ink", "paper"],
      ["paper-muted", "paper"],
      ["action-dark", "paper"],
      ["white", "action-dark"],
    ]) {
      const pair = [luminance(token(fg)), luminance(token(bg))].sort((a, b) => b - a);
      expect((pair[0] + 0.05) / (pair[1] + 0.05), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps map-outline, evidence and warning colors distinct from editorial chrome", () => {
    const style = read("src/styles/demos.css");
    expect(style).toContain("--stripe: #ffc814;");
    expect(style).toContain("--water: #46b4dc;");
    expect(style).toContain("--revision: #a970d8;");
    expect(style).toContain("--ochre: #cf9438;");
    expect(read("src/index.css")).toContain("--primary: 47 100% 54%;");
  });

  it("preserves the viewer's script hash, isolate policy and opt-in loading", () => {
    const frame = read("public/open-cities/map.html");
    const script = frame.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
    expect(script).toBeTruthy();
    const hash = createHash("sha256").update(script!).digest("base64");
    expect(frame).toContain(`'sha256-${hash}'`);
    expect(frame).toContain("default-src 'none'");
    expect(frame).toContain("worker-src 'none'");
    expect(frame).not.toContain("font-src");
    expect(read("public/open-cities/index.html")).toContain("Load live 3D city");
    expect(read("public/film/index.html")).toContain('controls playsinline preload="none"');
  });
});
