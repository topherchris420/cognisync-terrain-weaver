import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { GaugeRecord } from "./gaugeRain";
import { stormCapture } from "./gi";
import { briefQuery, buildBrief, buildFieldBrief, PARKING_FIELD_OPTIONS, REFERENCE_SCENARIO, type BriefSite, type FieldScenario } from "./parkingFieldBrief";
import { decodeOutline, encodeOutline, MAX_CORNERS, outlineAreaM2, outlineProblem, ownBriefSite, ownSiteParams, readOwnSite, readSpaces, sidesCross, snapCorner, type GroundLookups, type LngLat } from "./siteBrief";

const flushing = JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8"));
const queens = flushing.data.site.ring.slice(0, -1) as LngLat[];
const box = (metres: number, lat = 40, tall = metres): LngLat[] => {
  const [dx, dy] = [metres / (111_320 * Math.cos((lat * Math.PI) / 180)), tall / 111_130];
  return [[-90, lat], [-90 + dx, lat], [-90 + dx, lat + dy], [-90, lat + dy]];
};
const now = new Date("2026-12-22T12:00:00Z");
const gauge = (dailyMm: Array<number | null> = [5, 10, 0, 40, 80]): GaugeRecord => ({ id: "USW00014732", name: "LAGUARDIA AIRPORT", distanceKm: 4.6, dailyMm });
const lot = { corners: queens, name: "Test lot", spaces: null };
const brief = (site: BriefSite, scenario: Partial<FieldScenario> = {}) => {
  const result = buildBrief(site, { ...REFERENCE_SCENARIO, ...scenario });
  if (!result.ok) throw new Error(result.problems.join(" "));
  return result.brief;
};

describe("outline area", () => {
  it("matches the Queens lot’s projected area", () => {
    expect(Math.abs(outlineAreaM2(queens) / flushing.data.site.areaM2 - 1)).toBeLessThan(0.002);
  });
  it("does not depend on direction or on which corner comes first", () => {
    const area = outlineAreaM2(queens);
    expect(outlineAreaM2([...queens].reverse()) / area).toBeCloseTo(1, 4);
    expect(outlineAreaM2([...queens.slice(4), ...queens.slice(0, 4)]) / area).toBeCloseTo(1, 4);
  });
  it.each([18, 40, 61])("measures a 100 m square at %s° north", (lat) => {
    expect(outlineAreaM2(box(100, lat)) / 10_000).toBeCloseTo(1, 1);
  });
});

describe("outlines that cannot be used", () => {
  it.each<[RegExp, LngLat[]]>([
    [/at least three corners\. 2 so far/, box(50).slice(0, 2)],
    [/Two sides cross/, [box(50)[0], box(50)[2], box(50)[1], box(50)[3]]],
    [/under 1,000 ft²/, box(5)],
    [/over 10 acres/, box(300)],
    [/too thin/, box(300, 40, 2)],
  ])("explains %s", (message, corners) => {
    expect(outlineProblem(corners)).toMatch(message);
  });
  it("accepts a plain lot and the notched Queens lot", () => {
    expect(outlineProblem(box(50))).toBeNull();
    expect(outlineProblem(queens)).toBeNull();
    expect(sidesCross(queens)).toBe(false);
  });
});

describe("outline links", () => {
  it.each([["Queens", queens], ["the southern and eastern hemispheres", [[144.7, -13.4], [144.701, -13.4], [144.701, -13.401]] as LngLat[]]])("round-trips %s to six decimals", (_, corners) => {
    const text = encodeOutline(corners);
    expect(text).toMatch(/^[\w-]+$/);
    decodeOutline(text)!.forEach((c, i) => c.forEach((v, axis) => expect(Math.abs(v - corners[i][axis])).toBeLessThan(6e-7)));
    expect(encodeOutline(decodeOutline(text)!)).toBe(text);
  });
  it("measures the snapped corners exactly as the link will", () => {
    const drawn = queens.map(([lng, lat], i): LngLat => [lng + i * 3.3e-7, lat - i * 2.7e-7]).map(snapCorner);
    expect(decodeOutline(encodeOutline(drawn))).toEqual(drawn);
    expect(readOwnSite(new URLSearchParams(ownSiteParams({ ...lot, corners: drawn })))!.corners).toEqual(drawn);
  });
  it.each(["", "!!", "p1q6s", "zzzzzzzzzzzzzz", encodeOutline(queens).slice(0, -1), encodeOutline(Array.from({ length: MAX_CORNERS + 1 }, (_, i): LngLat => [i / 1e4, 0]))])("refuses %j instead of repairing it", (text) => {
    expect(decodeOutline(text) === null || outlineProblem(decodeOutline(text)!) !== null).toBe(true);
    expect(readOwnSite(new URLSearchParams({ outline: text }))).toBeNull();
  });
  it("carries the name and count, and nothing it was not given", () => {
    const own = readOwnSite(new URLSearchParams(ownSiteParams({ ...lot, name: "Lot A & B", spaces: 40 })))!;
    expect([own.name, own.spaces]).toEqual(["Lot A & B", 40]);
    expect(Object.keys(ownSiteParams(lot))).toEqual(["outline", "name"]);
  });
  it.each(["", "0", "-4", "4.5", "many", "12345"])("reads a parking count of %j as none, never zero", (raw) => {
    expect(readSpaces(raw)).toBeNull();
  });
});

describe("a brief for any lot", () => {
  it("is the Queens calculation, given the Queens outline", () => {
    const own = brief(ownBriefSite(lot, gauge(), now));
    const demo = buildFieldBrief(flushing, REFERENCE_SCENARIO);
    if (!demo.ok) throw new Error("no demo");
    const scale = own.site.areaM2 / demo.brief.site.areaM2;
    expect(own.baseline / demo.brief.baseline).toBeCloseTo(scale, 10);
    own.options.forEach((o, i) => {
      expect(o.allocation).toEqual(demo.brief.options[i].allocation);
      expect(o.central / demo.brief.options[i].central).toBeCloseTo(scale, 10);
      expect(o.cost.central / demo.brief.options[i].cost.central).toBeCloseTo(scale, 10);
      expect(o.central).toBe(stormCapture(own.site.areaM2, 25.4, [PARKING_FIELD_OPTIONS[i].allocation]).retrofitRunoffM3);
    });
  });
  it("changes one option at a time on the same lot and storm", () => {
    const site = ownBriefSite(lot, gauge(), now);
    const [before, after] = [brief(site, { stormId: "max" }), brief(site, { stormId: "max", edgesPct: 9 })];
    expect(after.baseline).toBe(before.baseline);
    expect(after.storm).toEqual(before.storm);
    expect(after.options[1]).toEqual(before.options[1]);
    expect(after.options[0].central).toBeLessThan(before.options[0].central);
  });
  it("names the gauge, its distance and its gaps", () => {
    const site = ownBriefSite(lot, gauge([5, null, 80]), now);
    const text = site.rain!.statement.map((p) => (typeof p === "string" ? p : p.text)).join("");
    expect(text).toBe("Rain: NOAA gauge USW00014732, LAGUARDIA AIRPORT, about 3 mi (5 km) away, retrieved December 22, 2026. 1 of 3 days have no usable reading and are left out.");
    expect(brief(site, { stormId: "max" }).storm).toMatchObject({ mm: 80, detail: "largest daily total at LAGUARDIA AIRPORT, 2015–2024" });
  });
  it("without a gauge offers only the published depth", () => {
    const site = ownBriefSite(lot, null, now);
    expect(brief(site).storm.mm).toBe(25.4);
    for (const stormId of ["typical", "heavy", "max"]) expect(buildBrief(site, { ...REFERENCE_SCENARIO, stormId })).toMatchObject({ ok: false, problems: [expect.stringMatching(/no usable rain depth/)] });
  });
  it("fingerprints the outline and the rain", () => {
    const hash = (corners: LngLat[], g: GaugeRecord | null) => ownBriefSite({ ...lot, corners }, g, now).contentHash;
    expect(hash(queens, gauge())).toBe(hash(queens, gauge()));
    expect(new Set([hash(queens, gauge()), hash(queens, gauge([1, 2])), hash(queens, null), hash(box(50), gauge())]).size).toBe(4);
  });
  it("prints soil and slope as records, and never lets them touch a number", () => {
    const ground: GroundLookups = {
      soil: { status: "ready", record: [{ symbol: "RvA", name: "Riverhead fine sandy loam", share: 1, group: "A", drainage: "Well drained", waterTableCm: null, bedrockCm: null }] },
      grade: { status: "ready", record: { slope: 0.02, bearing: 90, reliefFt: 4, year: 2022, highCorner: 0, lowCorner: 1, cornerDropFt: 4 } },
    };
    const words = (s: BriefSite) => s.records.flat().map((p) => (typeof p === "string" ? p : p.text)).join("");
    const [bare, read] = [ownBriefSite(lot, gauge(), now), ownBriefSite(lot, gauge(), now, ground)];
    expect(words(bare)).toContain("USDA soil map: not read yet.");
    expect(words(read)).toContain("hydrologic group A, well drained.");
    expect(words(read)).toContain("falls about 2.0% to the east");
    expect(words(ownBriefSite(lot, gauge(), now, { soil: { status: "failed" }, grade: { status: "failed" } }))).toContain("USGS lidar: the service did not answer, so no slope is shown.");
    expect(brief(read).options).toEqual(brief(bare).options);
    expect(read.contentHash).not.toBe(bare.contentHash);
  });
  it("puts the lot, the gauge and the scenario in its link", () => {
    const query = new URLSearchParams(briefQuery(ownBriefSite({ ...lot, spaces: 40 }, gauge(), now), { stormId: "heavy", edgesPct: 9, permeablePct: 40 }));
    expect(Object.fromEntries(query)).toEqual({ outline: encodeOutline(queens), name: "Test lot", spaces: "40", gauge: "USW00014732", storm: "heavy", garden: "9", paving: "40" });
  });
});
