import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { stableHash } from "@/lib/counterfactual/hashing";
import { decodeBase64, type Fixture, type ParkingData, type VineyardData } from "@/lib/agri/fixtures";
import { AGRI_SERIES_PATH, deriveAgriSeries, VINEYARD_DEMO_FIXTURE_PATH } from "./agri-fixture";

const ROOT = resolve(__dirname, "../../..");
const read = <T,>(path: string) => JSON.parse(readFileSync(resolve(ROOT, path), "utf8")) as T;

const vineyard = read<Fixture<VineyardData>>(VINEYARD_DEMO_FIXTURE_PATH);
const parking = read<Fixture<ParkingData>>("public/data/demos/flushing-parking-field.json");

describe("demonstration fixtures", () => {
  it.each([
    ["vineyard", vineyard],
    ["parking", parking],
  ] as const)("%s fixture records sources, licences and a matching content hash", (_, fixture) => {
    const p = fixture.provenance;
    expect(p.generator).toBe("scripts/fetch-demo-fixtures.ts");
    expect(Number.isNaN(Date.parse(p.retrievedAt))).toBe(false);
    expect(p.sources.length).toBeGreaterThan(0);
    for (const s of p.sources) {
      expect(s.url).toMatch(/^https:\/\//);
      expect(s.license.length).toBeGreaterThan(3);
      expect(s.attribution.length).toBeGreaterThan(3);
    }
    expect(p.method.length).toBeGreaterThan(0);
    expect(p.caveats.length).toBeGreaterThan(0);
    expect(p.contentHash).toBe(stableHash(fixture.data));
  });

  it("vineyard scenes are physically plausible after the offset handling", () => {
    const measured = vineyard.data.scenes.filter((s) => s.ndvi && !s.excluded);
    expect(measured.length).toBeGreaterThan(200);
    for (const s of measured) {
      for (const index of ["ndvi", "ndmi"] as const) {
        const v = s[index]!;
        expect(v.p10).toBeLessThanOrEqual(v.median);
        expect(v.median).toBeLessThanOrEqual(v.p90);
        // Dry bare soil sits near −0.1…−0.4 on NDMI; NDVI stays above −0.2 on land.
        expect(v.median).toBeGreaterThanOrEqual(index === "ndvi" ? -0.2 : -0.6);
        expect(v.median).toBeLessThanOrEqual(1);
      }
      // A vineyard's field-median NDVI never reaches dense-forest values; a
      // double-applied offset pushed it to 0.85–0.93.
      expect(s.ndvi!.median).toBeLessThan(0.82);
      expect(s.clearFraction).toBeGreaterThanOrEqual(0.3);
    }
    const excluded = vineyard.data.scenes.filter((s) => s.excluded);
    expect(excluded.every((s) => s.excluded === "radiometry")).toBe(true);
    expect(vineyard.data.flags.length).toBe(excluded.length);
    const o = vineyard.data.offsets;
    expect(o.alreadyApplied + o.metadata + o.baselineDefault).toBe(measured.length + excluded.length);
  });

  it("vineyard maps decode to the recorded window", () => {
    const { cols, rows } = vineyard.data.grid.mapWindow;
    expect(vineyard.data.maps.length).toBeGreaterThan(0);
    for (const m of vineyard.data.maps) {
      expect(decodeBase64(m.ndvi).length).toBe(cols * rows);
      expect(decodeBase64(m.ndmi).length).toBe(cols * rows);
    }
  });

  it("vineyard weather is complete enough for the water balance", () => {
    const w = vineyard.data.weather;
    expect(w.precipMm.length).toBe(w.et0Mm.length);
    const missing = w.precipMm.filter((v) => v === null).length + w.et0Mm.filter((v) => v === null).length;
    expect(missing / (2 * w.precipMm.length)).toBeLessThan(0.01);
    expect(w.source).toBe("NASA POWER MERRA-2");
    expect(w.precipMm.length).toBeGreaterThan(2800);
    expect(w.precipMm.every((v) => v === null || (Number.isFinite(v) && v >= 0))).toBe(true);
    expect(w.et0Mm.every((v) => v === null || (Number.isFinite(v) && v >= 0))).toBe(true);
  });

  it("publishes reanalysis weather only, with no foreign-station observations or aggregates", () => {
    expect(Object.keys(vineyard.data.weather).sort()).toEqual([
      "cellElevationM", "et0Mm", "lapseShiftC", "precipMm", "siteElevationM", "source", "start",
    ]);
    expect(vineyard.provenance.sources.some((s) => s.name.includes("NASA POWER"))).toBe(true);
    expect(JSON.stringify(vineyard.provenance)).not.toMatch(/Telavi|GG000037553|GHCN-daily/i);
    expect(JSON.stringify(deriveAgriSeries(vineyard))).not.toMatch(/Telavi|GG000037553|rainCheck|pairedDays/i);
  });

  it("parking rain is ten complete years", () => {
    expect(parking.data.rain.dailyMm.length).toBe(3653);
    expect(parking.data.rain.dailyMm.every((v) => v === null || (v >= 0 && v < 400))).toBe(true);
    expect(parking.data.site.areaM2).toBeGreaterThan(1000);
  });
});

describe("agriculture experiment series", () => {
  it("is exactly what the demonstration fixture derives to", () => {
    const committed = read<ReturnType<typeof deriveAgriSeries>>(`experiments/data/${AGRI_SERIES_PATH}`);
    const derived = deriveAgriSeries(vineyard);
    expect(committed.provenance.contentHash).toBe(derived.provenance.contentHash);
    expect(committed.data.derivedFrom.contentHash).toBe(vineyard.provenance.contentHash);
    expect(committed).toEqual(derived);
  });
});
