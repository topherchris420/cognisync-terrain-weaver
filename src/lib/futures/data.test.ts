import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { contentHash } from "@/lib/urban-substrate/sha256";
import { MIN_GROUP, summarizeEnergy, summarizeRamps, type EnergyRow } from "./aggregate";
import { reachable, type WalkGraph } from "./compile";
import { mainPart, maskArea, maskGrid, maskSampler, pointInRings } from "./geo";
import type { FuturesBaseline, FuturesScene } from "./types";

const PUBLIC = resolve(__dirname, "../../../public/data/futures");
const FROZEN = resolve(__dirname, "../../../experiments/data/futures");
const baseline = JSON.parse(readFileSync(resolve(PUBLIC, "baseline.json"), "utf8")) as FuturesBaseline;
const scene = JSON.parse(readFileSync(resolve(PUBLIC, "scene.json"), "utf8")) as FuturesScene;

const row = (id: number, type: string, eui = 70, area = 100_000, parent?: number): EnergyRow => ({
  property_id: String(id), primary_property_type_self: type, site_eui_kbtu_ft: String(eui), site_energy_use_kbtu: String(eui * area),
  property_gfa_self_reported: String(area), parent_property_id: parent ? String(parent) : "Not Applicable: Standalone Property",
});
const many = (n: number, type: string, from: number) => Array.from({ length: n }, (_, i) => row(from + i, type));

describe("published files", () => {
  it("carry no building, lot, owner or address identifier", () => {
    const files = [...readdirSync(PUBLIC).map((f) => resolve(PUBLIC, f)), ...readdirSync(FROZEN).map((f) => resolve(FROZEN, f))];
    expect(files.length).toBeGreaterThan(8);
    for (const file of files) {
      const body = JSON.parse(readFileSync(file, "utf8")) as { data?: unknown };
      const text = JSON.stringify(body.data ?? { ...body, sources: undefined });
      expect(text, file).not.toMatch(/"(bin|bbl|doittId|base_bbl|property_id|property_name|parent_property_id|address|owner|rampid|cornerid|sourceId|constructionYear)"/i);
    }
  });

  it("never publish an energy group small enough to point at one building", () => {
    expect(Math.min(...baseline.energy.groups.map((g) => g.properties))).toBeGreaterThanOrEqual(MIN_GROUP);
  });

  it("match their own hashes", () => {
    for (const file of [baseline, scene]) {
      const { hash, ...body } = file;
      expect(contentHash(body)).toBe(hash);
    }
  });

  it("add up", () => {
    const { groundFt, withGround, count } = baseline.buildings;
    expect(groundFt.counts.reduce((a, b) => a + b, 0)).toBe(withGround);
    expect(withGround).toBeLessThanOrEqual(count);
    const c = baseline.sandyCheck;
    expect(c.both + c.modelOnly + c.recordOnly + c.neither).toBe(withGround);
    const reach = baseline.access.cornersWithin400;
    expect([...reach].sort((a, b) => a - b)).toEqual(reach);
    expect(reach[reach.length - 1]).toBeLessThanOrEqual(baseline.access.corners);
  });

  it("keep the whole scene on the plate", () => {
    const limit = scene.radiusM / scene.unitM;
    const far = scene.buildings.flatMap(([, , , , ring]) => ring.filter((_, i) => i % 2 === 0).map((x, i) => Math.hypot(x, ring[2 * i + 1])));
    expect(Math.max(...far)).toBeLessThanOrEqual(limit);
    expect(existsSync(resolve(PUBLIC, "scene.json"))).toBe(true);
  });
});

describe("summarizeEnergy", () => {
  it("drops a campus child when its parent reports too", () => {
    const rows = [...many(12, "Office", 1), row(90, "Office", 70, 100_000, 1)];
    expect(summarizeEnergy(rows)).toMatchObject({ kept: 12, dropped: { campusChild: 1 } });
  });

  it("folds small groups together and refuses to publish a small remainder", () => {
    const folded = summarizeEnergy([...many(12, "Office", 1), ...many(4, "Hotel", 50), ...many(8, "Museum", 70)]);
    expect(folded.groups.map((g) => [g.use, g.properties])).toEqual([["office", 12], ["other", 12]]);
    expect(() => summarizeEnergy([...many(12, "Office", 1), ...many(3, "Museum", 70)])).toThrow(/at least 10/);
  });

  it("drops implausible and missing readings and counts them", () => {
    const rows = [...many(12, "Office", 1), row(60, "Office", 2211), row(61, "Office", 0), { property_id: "62" }];
    expect(summarizeEnergy(rows).dropped).toEqual({ campusChild: 0, missing: 1, implausible: 2 });
  });
});

describe("summarizeRamps", () => {
  it("needs both a gentle slope and a good warning surface, and ignores missing codes", () => {
    const ramp = (slope: string, dws: string) => ({ ramp_running_slope_total: slope, dws_conditions: dws, geocyclora: "2019-01-02T00:00:00.000" });
    expect(summarizeRamps([ramp("5", "Good Condition"), ramp("-9", "Good Condition"), ramp("5", "Missing"), ramp("999.0", "Good Condition")])).toMatchObject({
      surveyed: 4, measured: 3, slopeWithinLimit: 2, warningGood: 2, passesScreen: 1, surveyedFrom: "2019-01",
    });
  });
});

describe("the place", () => {
  it("leaves out the pieces of the official area on the Brooklyn shore", () => {
    const at = (lon: number, lat: number, size: number) => [[[lon, lat], [lon + size, lat], [lon + size, lat + size], [lon, lat + size], [lon, lat]]];
    const both = { type: "MultiPolygon", coordinates: [at(-73.998, 40.698, 0.001), at(-74.016, 40.703, 0.01), at(-74, 40.694, 0.002)] };
    const { rings, keptShare } = mainPart(both);
    expect(rings).toHaveLength(1);
    expect(keptShare).toBeCloseTo(100 / 105, 3);
    const scene = JSON.parse(readFileSync(resolve(PUBLIC, "scene.json"), "utf8")) as FuturesScene;
    expect(scene.boundary).toHaveLength(1);
    // Nothing counted as inside may stand east of the East River's middle.
    for (const [flags, , , , ring] of scene.buildings) if (flags & 1) expect(ring[0] * scene.unitM).toBeLessThan(900);
  });
});

describe("geometry", () => {
  const square = (x: number, y: number, s: number): [number, number][] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];

  it("counts overlapping shapes once and only inside the boundary", () => {
    expect(maskArea([[square(0, 0, 10)], [square(5, 0, 10)]], [square(0, 0, 12)], 1)).toBe(120);
  });

  it("reads a stored mask back as it was drawn", () => {
    const at = maskSampler(maskGrid([[square(4, 4, 8)]], [square(0, 0, 20)], 2));
    expect([at([5, 5]), at([11, 11]), at([13, 5]), at([-50, 0])]).toEqual([true, true, false, false]);
    expect(pointInRings([5, 5], [square(0, 0, 10), square(4, 4, 2)])).toBe(false);
  });

  it("walks along streets, not across blocks", () => {
    const graph: WalkGraph = { ids: ["a", "b", "c", "d"], at: [[0, 0], [300, 0], [300, 300], [0, 300]], neighbours: [[[1, 300]], [[0, 300], [2, 300]], [[1, 300], [3, 300]], [[2, 300]]] };
    expect([...reachable(graph, [0, 0], 400)]).toEqual([0, 1]);
  });
});
