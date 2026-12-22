import { afterEach, describe, expect, it, vi } from "vitest";
import { FRAME, imageryZoom, markup } from "./markup";
import { metresPerDegree, outlineAreaM2, type LngLat } from "./siteBrief";

const box = (w: number, h: number, lat = 41.93, lng = -74): LngLat[] => {
  const [mx, my] = metresPerDegree(lat);
  return [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]): LngLat => [lng + (x * 0.3048) / mx, lat + (y * 0.3048) / my]);
};
afterEach(() => vi.unstubAllGlobals());

describe("mark-up sheet scale", () => {
  it.each([
    [60, 40, 10],
    [130, 130, 20],
    [200, 150, 30],
    [240, 280, 50],
    [660, 660, 100],
    [4500, 95, 800],
  ])("draws a %i by %i ft lot at 1 in to %i ft", (w, h, scale) => {
    const plan = markup(box(w, h));
    expect(plan.feetPerInch).toBe(scale);
    // A side measured on paper times the scale is the side on the ground.
    const [a, b] = plan.corners;
    expect((Math.hypot(b[0] - a[0], b[1] - a[1]) / plan.w) * FRAME.w * scale).toBeCloseTo(w, 0);
    for (const [x, y] of plan.corners) expect(x >= 0 && x <= plan.w && y >= 0 && y <= plan.h).toBe(true);
  });
  it.each([18, 41.93, 64.8])("keeps the area it draws, at latitude %f", (lat) => {
    const lot = box(200, 150, lat);
    const { corners: c } = markup(lot);
    const ft2 = Math.abs(c.reduce((s, [x, y], i) => s + x * c[(i + 1) % 4][1] - c[(i + 1) % 4][0] * y, 0)) / 2;
    expect(ft2 * 0.3048 ** 2).toBeCloseTo(outlineAreaM2(lot), 0);
  });
  it.each([18, 41.93, 64.8])("lays the photograph under the outline, not beside it, at latitude %f", (lat) => {
    const lot = box(200, 150, lat);
    const plan = markup(lot);
    const n = 2 ** plan.zoom;
    lot.forEach(([lng, la], i) => {
      // Where web mercator puts this corner inside its tile, worked separately.
      const [col, row] = [((lng + 180) / 360) * n, ((1 - Math.log(Math.tan((la * Math.PI) / 180) + 1 / Math.cos((la * Math.PI) / 180)) / Math.PI) / 2) * n];
      const tile = plan.tiles(plan.zoom).find((t) => t.key === `${plan.zoom}/${Math.floor(row)}/${Math.floor(col)}`)!;
      // Half a foot is under a fiftieth of an inch at this scale.
      expect(Math.abs(tile.x + (col % 1) * tile.w - plan.corners[i][0])).toBeLessThan(0.5);
      expect(Math.abs(tile.y + (row % 1) * tile.h - plan.corners[i][1])).toBeLessThan(0.5);
    });
  });
  it("covers the whole frame with tiles", () => {
    const plan = markup(box(200, 150));
    const tiles = plan.tiles(plan.zoom);
    expect(Math.min(...tiles.map((t) => t.x))).toBeLessThanOrEqual(0);
    expect(Math.min(...tiles.map((t) => t.y))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.x + t.w))).toBeGreaterThanOrEqual(plan.w);
    expect(Math.max(...tiles.map((t) => t.y + t.h))).toBeGreaterThanOrEqual(plan.h);
    expect(tiles.length).toBeLessThan(80);
  });
  it("steps down to a zoom that has imagery everywhere on the sheet", async () => {
    const plan = markup(box(60, 40));
    expect(plan.zoom).toBe(20);
    vi.stubGlobal("fetch", async (url: string) => ({ ok: true, json: async () => ({ data: url.includes("/tilemap/18/") ? [1, 1] : [1, 0] }) }));
    expect(await imageryZoom(plan)).toBe(18);
  });
});
