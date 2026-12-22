import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lotPlan } from "./lotPlan";
import { AERIAL, aerialFrame, footDeepSquare } from "./queensAerial";

const ring = JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8")).data.site.ring as Array<[number, number]>;

describe("the Queens photograph", () => {
  it("puts the lot where it is in the picture", () => {
    const f = aerialFrame(ring[0]);
    const { x, y, w, h } = lotPlan(ring).bounds;
    // Measured on the picture itself: the lot's edges, in pixels.
    const px = [x, x + w].map((v) => ((v - f.x) / f.w) * AERIAL.w);
    const py = [y, y + h].map((v) => ((v - f.y) / f.h) * AERIAL.h);
    [...px, ...py].forEach((v, i) => expect(Math.abs(v - [1270, 1953, 527, 1105][i])).toBeLessThan(4));
  });

  it("is about 130 yards of Flushing for each 1,000 pixels", () => {
    expect(aerialFrame(ring[0]).w / AERIAL.w).toBeCloseTo(0.113, 3);
  });

  it("holds the volume it is drawn for", () => {
    expect(footDeepSquare(50) ** 2 * 0.3048).toBeCloseTo(50, 9);
  });
});
