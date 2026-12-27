import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWeather, outOfDate, readWeather, weatherRain } from "./forecast";

const now = Date.parse("2026-10-01T11:29:05Z");
const issued = "2026-10-01T11:00:00+00:00";
const hours = (i: number) => new Date(Date.parse(issued) + 3600000 * i).toISOString();
const interval = (i: number, value: number | null = 6) => ({ validTime: hours(i) + "/PT6H", value });
const values = [interval(0), interval(6), interval(12), interval(18), interval(24, 12)];
const data = (v = values, updateTime = issued, uom = "wmoUnit:mm") => ({ properties: { updateTime, quantitativePrecipitation: { values: v, uom } } });
const grid = "LWX/98,71";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("NWS point forecast", () => {
  it("prorates partial intervals at both edges and never treats a six-hour total as an hourly rate", () => {
    const w = readWeather(data(), grid, now);
    expect(w.start).toBe(hours(1));
    expect(w.hourlyMm).toEqual([...Array(23).fill(1), 2]);
    expect(weatherRain(w)).toHaveLength(1440);
    expect(weatherRain(w).reduce((a, b) => a + b, 0)).toBeCloseTo(25 / 25.4, 9);
    expect(outOfDate(w, now)).toBe(false);
    expect(outOfDate(w, Date.parse(hours(2)))).toBe(true);
    expect(readWeather(data([{ validTime: hours(0) + "/P1DT1H", value: 0 }]), grid, now).hourlyMm).toEqual(Array(24).fill(0));
  });
  it("withholds malformed, stale, future, missing, duplicate or unknown-unit totals", () => {
    for (const input of [
      data([]),
      data(values.slice(1)),
      data([...values, interval(24)]),
      data([interval(0, null), ...values.slice(1)]),
      data([{ validTime: "tomorrow/PT6H", value: 0 }]),
      data(values, hours(-13)),
      data(values, hours(5)),
      data(values, issued, "in"),
      data([interval(0, -1)]),
      data([interval(0, 5000), ...values.slice(1)]),
    ])
      expect(() => readWeather(input, grid, now)).toThrow();
  });
  it("uses only the rounded point and a validated NWS grid, without sending the page address", async () => {
    vi.useFakeTimers().setSystemTime(now);
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ properties: { gridId: "LWX", gridX: 98, gridY: 71, forecastGridData: "https://elsewhere.example" } }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => data() });
    vi.stubGlobal("fetch", request);
    const signal = new AbortController().signal;
    const forecast = await fetchWeather([-77.010201, 38.876902], signal);
    expect(forecast.grid).toBe(grid);
    expect(request.mock.calls.map(([url]) => url)).toEqual([
      "https://api.weather.gov/points/38.8769,-77.0102",
      "https://api.weather.gov/gridpoints/LWX/98,71",
    ]);
    for (const [, opts] of request.mock.calls) expect(opts).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", signal });
  });
});
