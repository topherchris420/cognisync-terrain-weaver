import { afterEach, describe, expect, it, vi } from "vitest";
import { compass, fitPlane, gradeStatement, gridInside, halfFeet, readGrade, readSoil, soilStatement, type Lookup } from "./groundRecords";
import { metresPerDegree, type LngLat } from "./siteBrief";

/** About 60 m by 40 m. */
const LOT: LngLat[] = [[-74.0025, 41.93], [-74.001777, 41.93], [-74.001777, 41.93036], [-74.0025, 41.93036]];
const [mx, my] = metresPerDegree(41.93);
const text = (parts: ReturnType<typeof soilStatement>) => parts.map((p) => (typeof p === "string" ? p : p.text)).join("");
const ready = <T,>(record: T): Lookup<T> => ({ status: "ready", record });
afterEach(() => vi.unstubAllGlobals());

describe("soil map", () => {
  const serve = (rows: unknown[] | undefined) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      asked.push(String(init.body));
      return { ok: true, json: async () => (rows ? { Table: rows } : {}) };
    });
    return asked;
  };
  it("weighs each map unit by its share of the lot, and keeps a missing rating missing", async () => {
    const asked = serve([
      ["RvA", "Riverhead fine sandy loam, 0 to 3 percent slopes", "A", "Well drained", null, "", "300"],
      ["UbB", "Urban land", null, null, "46", "0", "100"],
    ]);
    const soil = (await readSoil(LOT))!;
    expect(soil.map((u) => u.share)).toEqual([0.75, 0.25]);
    expect(soil[0]).toMatchObject({ group: "A", waterTableCm: null, bedrockCm: null });
    expect(soil[1]).toMatchObject({ group: null, drainage: null, waterTableCm: 46, bedrockCm: 0 });
    expect(text(soilStatement(ready(soil)))).toBe("USDA soil map: 75% of the lot is Riverhead fine sandy loam, 0 to 3 percent slopes (RvA), hydrologic group A, well drained.");
    expect(text(soilStatement(ready([{ ...soil[1], share: 1 }])))).toBe("USDA soil map: Urban land (UbB), no hydrologic group rated, water table as shallow as 1.5 ft, bedrock as shallow as under 0.5 ft.");
    // The polygon sent is closed, longitude first.
    expect(new URLSearchParams(asked[0]).get("query")).toContain("polygon((-74.002500 41.930000,-74.001777 41.930000,-74.001777 41.930360,-74.002500 41.930360,-74.002500 41.930000))");
  });
  it("tells an unmapped lot from a service that failed", async () => {
    serve(undefined);
    expect(await readSoil(LOT)).toBeNull();
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 500 }));
    await expect(readSoil(LOT)).rejects.toThrow("500");
    expect(text(soilStatement({ status: "none" }))).toBe("USDA soil map: this lot is not mapped.");
    expect(text(soilStatement({ status: "failed" }))).toBe("USDA soil map: the service did not answer, so no soil is shown.");
  });
});

describe("fall of the ground", () => {
  /** Serves heights from `z(x, y)`, metres east and north of the lot's first corner. */
  const serve = (z: (x: number, y: number) => number, about: object = { resolution: 1, attributes: { AcquisitionDate: "3/6/2022" } }, bytes?: ArrayBuffer) =>
    vi.stubGlobal("fetch", async (raw: string) => {
      const url = new URL(raw);
      if (url.hostname.startsWith("epqs")) return { ok: true, json: async () => about };
      const [west, south, east, north] = url.searchParams.get("bbox")!.split(",").map(Number);
      const [cols, rows] = url.searchParams.get("size")!.split(",").map(Number);
      // Not square, and the service would widen the box and shift every reading.
      expect(east - west).toBeCloseTo(north - south, 6);
      const view = new DataView(new ArrayBuffer(4 * cols * rows + 72));
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const [lng, lat] = [west + ((c + 0.5) / cols) * (east - west), north - ((r + 0.5) / rows) * (north - south)];
          view.setFloat32(4 * (r * cols + c), z((lng - LOT[0][0]) * mx, (lat - LOT[0][1]) * my), true);
        }
      return { ok: true, arrayBuffer: async () => bytes ?? view.buffer };
    });

  it.each([
    [90, (x: number) => 100 - 0.03 * x],
    [180, (_: number, y: number) => 100 + 0.03 * y],
    [225, (x: number, y: number) => 100 + (0.03 * (x + y)) / Math.SQRT2],
  ])("finds a 3%% fall towards %i degrees", async (bearing, z) => {
    serve(z);
    const grade = (await readGrade(LOT))!;
    expect(grade.slope).toBeCloseTo(0.03, 4);
    expect(grade.bearing).toBeCloseTo(bearing, 0);
    expect(grade.year).toBe(2022);
  });
  it("names the high and low corners and the drop between them", async () => {
    serve((x, y) => 100 - 0.02 * x + 0.01 * y);
    const grade = (await readGrade(LOT))!;
    expect([grade.highCorner, grade.lowCorner]).toEqual([3, 1]);
    expect(grade.cornerDropFt).toBeCloseTo((0.02 * 60 + 0.01 * 40) / 0.3048, 1);
    expect(text(gradeStatement(ready(grade)))).toBe("USGS lidar, 2022: falls about 2.2% to the southeast, about 5 ft from high to low.");
  });
  it.each([
    ["nearly flat ground", (x: number) => 100 - 0.002 * x],
    ["a lot that drains to its middle", (x: number, y: number) => 100 + 0.03 * Math.hypot(x - 30, y - 20)],
  ])("gives no direction for %s", async (_, z) => {
    serve(z);
    const grade = (await readGrade(LOT))!;
    expect(grade).toMatchObject({ slope: null, bearing: null });
    expect(text(gradeStatement(ready(grade)))).toMatch(/no single direction of fall/);
  });
  it("does not use a coarse grid or a hole in the data", async () => {
    serve(() => 100, { resolution: 10 });
    expect(await readGrade(LOT)).toBeNull();
    serve((x) => (x > 20 ? -3.4e38 : 100));
    expect(await readGrade(LOT)).toBeNull();
  });
  it("fails, and does not guess, when the service sends something else", async () => {
    serve(() => 100, undefined, new ArrayBuffer(90));
    await expect(readGrade(LOT)).rejects.toThrow("no grid");
  });
  it("tries once more when the service turns a request away, then gives up", async () => {
    let refusals = 1;
    let calls = 0;
    serve(() => 100);
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("exportImage") && ++calls && refusals-- > 0) return { ok: false, status: 502 };
      return real(url);
    });
    expect(await readGrade(LOT)).toMatchObject({ slope: null, reliefFt: 0 });
    [refusals, calls] = [9, 0];
    await expect(readGrade(LOT)).rejects.toThrow("502");
    expect(calls).toBe(2);
  });
  it("samples only inside the outline", () => {
    const notched: LngLat[] = [[0, 0], [0.001, 0], [0.001, 0.001], [0.0005, 0.001], [0.0005, 0.0005], [0, 0.0005]];
    const [x1, y1] = metresPerDegree(0);
    const points = gridInside(notched);
    expect(points.length).toBeGreaterThan(40);
    expect(points.some(([x, y]) => x < 0.0005 * x1 && y > 0.0005 * y1)).toBe(false);
  });
  it("fits a plane, and refuses points in a line", () => {
    expect(fitPlane([[0, 0, 1], [1, 0, 2], [0, 1, 4], [1, 1, 5]])).toMatchObject({ dx: 1, dy: 3, fit: 1 });
    expect(fitPlane([[0, 0, 1], [1, 1, 2], [2, 2, 3]])).toBeNull();
  });
  it("rounds to what lidar supports", () => {
    expect([0.1, 0.3, 0.74, 8.96].map(halfFeet)).toEqual(["under 0.5 ft", "about 0.5 ft", "about 0.5 ft", "about 9 ft"]);
    expect([0, 44, 143, 350].map(compass)).toEqual(["north", "northeast", "southeast", "north"]);
  });
});
