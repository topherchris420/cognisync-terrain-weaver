import { describe, expect, it } from "vitest";
import { EXAMPLE } from "./design";
import { projectFromParams } from "./project";
import { newDraft, restoreStudy, saveStudy, seriesCsv } from "./record";
import { route } from "./route";
import { observations, parseStorm, STORM_TEMPLATE, stormRain } from "./storm";

const header = "minute,rain_in,observed_depth_in\n";
const read = (rows: string) => parseStorm(header + rows, "storm.csv");

describe("Storm and ponding observations", () => {
  it("allocates interval totals without inventing readings or losing rain", () => {
    const storm = read("2,0.4,\n5,0.6,0\n10,0,0.1\n");
    const rain = stormRain(storm);
    expect(rain).toHaveLength(10);
    expect(rain[0]).toBe(0.2);
    expect(rain[4]).toBeCloseTo(0.2);
    expect(rain[5]).toBe(0);
    expect(rain.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(storm.rows.map((r) => r[2])).toEqual([null, 0, 0.1]);
    expect(stormRain(parseStorm(STORM_TEMPLATE, "template.csv"))).toHaveLength(60);
    expect(parseStorm("minute,rain_in\n10,1\n", "simple.csv").rows).toEqual([[10, 1, null]]);
  });
  it("compares only reported times and excludes capped observations from error statistics", () => {
    const event = read("1,0,1.25\n2,0,\n3,0,1.75\n4,0,7\n5,0,0");
    const run = route({ ...EXAMPLE, standingIn: 1, outfallCfs: 0 }, 12_000, stormRain(event));
    const comparison = observations(event, run, 6);
    expect(comparison.samples).toHaveLength(4);
    expect(comparison.count).toBe(2);
    expect(comparison.meanError).toBe(-0.5);
    expect(comparison.meanAbsolute).toBe(0.5);
    const csv = seriesCsv(run, comparison).trim().split("\r\n").slice(1);
    expect(csv[0].startsWith("0,")).toBe(true);
    expect(csv[1].endsWith(",1.25,-0.25")).toBe(true);
    expect(csv[2].endsWith(",,")).toBe(true);
    expect(csv[4].endsWith(",7,")).toBe(true);
    expect(csv[5].endsWith(",0,")).toBe(true);
    const spilling = route({ ...EXAMPLE, outfallCfs: 0, availablePct: 0 }, 12_000, [2, 2, 2, 2, 2]);
    expect(observations(event, spilling, 6).count).toBe(0);
  });
  it("rejects broken time series, unsupported units, missing totals and non-numeric cells", () => {
    for (const bad of [
      "",
      "4,1,0",
      "5,1",
      "5,,1",
      "5,-1,0",
      "5,1,-1",
      "5,1,NaN",
      "1,0,\n1,0,\n5,1,",
      "6,1,\n5,1,",
      "5,20,\n10,0.00001,",
      "1441,1,0",
      "5,=5+1,0",
      "5.5,1,0",
      "5,1,121",
      "1,1,\n\n6,1,",
    ])
      expect(() => read(bad)).toThrow();
    expect(() => parseStorm("minute,rain_mm\n10,25.4", "e.csv")).toThrow(/headings/);
  });
  it("saves and restores a full day of minute readings and prevents mixed rain sources", () => {
    const p = projectFromParams(new URLSearchParams())!;
    const d = newDraft(p);
    d.localStorm = read(Array.from({ length: 1440 }, (_, i) => `${i + 1},0.000127,1.12345`).join("\n"));
    const text = saveStudy(p, d, new Date());
    expect(restoreStudy(p, text)).toEqual(d);
    d.weather = { grid: "LWX/1,2", issued: new Date().toISOString(), start: new Date().toISOString(), hourlyMm: Array(24).fill(1) };
    expect(() => saveStudy(p, d, new Date())).toThrow();
  });
});
