import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "..");

function sources(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return sources(path);
    return path.endsWith(".ts") && !path.endsWith(".test.ts") ? [path] : [];
  });
}

// Vite and TypeScript accept both of these, so only a deploy would reveal them.
describe("edge function imports resolve in Deno", () => {
  it.each(sources(ROOT).map((path) => [path.slice(ROOT.length + 1), path]))("%s", (_name, path) => {
    const specifiers = [...readFileSync(path, "utf8").matchAll(/^(?:import|export|\})[^;"]*from "([^"]+)"/gm)].map((match) => match[1]);
    for (const specifier of specifiers) {
      expect(specifier, "path aliases do not exist outside the app").not.toMatch(/^(npm:)?@\//);
      if (specifier.startsWith(".")) expect(specifier, "Deno needs the file extension").toMatch(/\.ts$/);
    }
  });
});
