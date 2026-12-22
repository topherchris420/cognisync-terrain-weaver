import { afterEach, describe, expect, it, vi } from "vitest";
import { findGauge, kmBetween, readDepthMm, readGauge } from "./gaugeRain";

const DAYS = 3653;
const AT: [number, number] = [-73.832, 40.76];
type Reply = { meta?: unknown; data?: unknown; error?: string };
const station = (id: string, lng: number, range: [string, string] | [] = ["1940-01-01", "2026-12-21"]) => ({ name: `GAUGE ${id}`, ll: [lng, 40.76], sids: [`${id} 6`, "14732 1"], valid_daterange: [range] });
const days = (missing = 0) => Array.from({ length: DAYS }, (_, i) => ["day", i < missing ? "M" : "0.50"]);

/** Answers each request from the query it carries, and records the queries. */
function serve(answer: (endpoint: string, query: Record<string, string>) => Reply | number) {
  const asked: Array<[string, Record<string, string>]> = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const u = new URL(url);
    const query = JSON.parse(u.searchParams.get("params")!);
    asked.push([u.pathname.slice(1), query]);
    const reply = answer(u.pathname.slice(1), query);
    return typeof reply === "number" ? { ok: false, status: reply } : { ok: true, json: async () => reply };
  });
  return asked;
}
afterEach(() => vi.unstubAllGlobals());

describe("daily rain readings", () => {
  it("converts inches and keeps a trace as an observed zero", () => {
    expect(readDepthMm("1.00")).toBeCloseTo(25.4);
    expect(readDepthMm("0.00")).toBe(0);
    expect(readDepthMm("T")).toBe(0);
  });
  it.each(["M", "S", "1.20A", "", " ", null, undefined, "-1", "NaN", 3])("treats %j as missing, not dry", (raw) => {
    expect(readDepthMm(raw)).toBeNull();
  });
});

describe("choosing a gauge", () => {
  it("measures distance", () => {
    expect(kmBetween([-73.832, 40.76], [-73.969, 40.779])).toBeCloseTo(11.7, 0);
  });
  it("takes the nearest gauge that is complete enough, passing over the rest", async () => {
    const asked = serve((endpoint, q) => {
      if (endpoint === "StnMeta")
        return { meta: [station("FAR00000001", -73.7), station("NEAR0000001", -73.83), station("MID00000001", -73.8), station("NEW00000001", -73.832, ["2020-01-01", "2026-01-01"]), station("NONE0000001", -73.832, []), { ...station("X", -73.832), sids: ["1 1"] }] };
      return { meta: station(q.sid, -73.8), data: days(q.sid.startsWith("NEAR") ? 200 : 100) };
    });
    const found = await findGauge(AT);
    expect(found).toMatchObject({ id: "MID00000001", name: "GAUGE MID00000001" });
    expect(found!.dailyMm.filter((v) => v === null)).toHaveLength(100);
    expect(asked.map(([e, q]) => q.sid ?? e)).toEqual(["StnMeta", "NEAR0000001", "MID00000001"]);
  });
  it("sends only an approximate location", async () => {
    const asked = serve(() => ({ meta: [] }));
    expect(await findGauge([-73.8321234, 40.7600987])).toBeNull();
    expect(asked[0][1].bbox).toMatch(/^(-?\d+\.\d\d,?){4}$/);
  });
  it("ignores gauges out of range", async () => {
    const asked = serve(() => ({ meta: [station("FAR00000001", -72.9)] }));
    expect(await findGauge(AT)).toBeNull();
    expect(asked).toHaveLength(1);
  });
  it("refuses a record that is short or unknown", async () => {
    serve(() => ({ meta: station("A", -73.8), data: days().slice(1) }));
    expect(await readGauge("A", AT)).toBeNull();
    serve(() => ({ error: "Unknown sid" }));
    expect(await readGauge("A", AT)).toBeNull();
  });
  it("throws when the service fails, so failure is never reported as “no gauge”", async () => {
    serve(() => 503);
    await expect(findGauge(AT)).rejects.toThrow(/503/);
  });
});
