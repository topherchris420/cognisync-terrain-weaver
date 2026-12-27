import { describe, expect, it } from "vitest";
import { halfStreetLot, halfStreetStorm } from "./halfStreet";

describe("Half Street SW parallel catchments", () => {
  it("uses the fixed DC outline, independent of the tour selection", () => {
    expect(halfStreetLot.stop.id).toBe("48110941");
    expect(halfStreetLot.site.areaM2).toBeCloseTo(4633.250511, 5);
  });

  // Independent event balances in ft³. Low depth and half available are distinct scenarios.
  it.each([
    // in, all asphalt, paving spill, garden spill, half available spill, low depth spill
    [1, 3286.99763, 0, 0, 0, 0],
    [1.2, 4096.36588, 0, 0, 0, 0],
    [2, 7374.20373, 0, 0, 3146.75863, 1428.73080],
    [2.6, 9850.42434, 798.94048, 265.24806, 5629.23390, 3911.20608],
    [4, 15647.74728, 4573.51978, 2295.57497, 11434.14011, 9716.11228],
    [8.3, 33497.38497, 16182.12151, 8544.21560, 29291.38248, 27573.35466],
  ])("matches the %s inch storm", (rain, baseline, paving, garden, half, low) => {
    const event = halfStreetStorm(rain, 100);
    expect(event.baselineFt3).toBeCloseTo(baseline, 4);
    expect(event.pavingOverflowFt3).toBeCloseTo(paving, 4);
    expect(event.gardenOverflowFt3).toBeCloseTo(garden, 4);
    expect(halfStreetStorm(rain, 50).overflowFt3).toBeCloseTo(half, 4);
    expect(halfStreetStorm(rain, 100, "low").overflowFt3).toBeCloseTo(low, 4);
  });

  it("routes all asphalt once and accounts for direct rain on both footprints", () => {
    for (const rain of [0, 1.2, 2.35, 4, 8.3, 20]) {
      for (const percent of [0, 37.5, 50, 100]) {
        const event = halfStreetStorm(rain, percent);
        const directRain = halfStreetLot.site.areaM2 / 0.3048 ** 2 * 0.36 * rain / 12;
        expect(event.inflowFt3).toBeCloseTo(0.64 * event.baselineFt3 + directRain, 8);
        expect(event.capacityFt3).toBeCloseTo(9130.090729 * percent / 100, 5);
        expect(event.storedFt3).toBeLessThanOrEqual(event.capacityFt3);
        expect(event.overflowFt3).toBeCloseTo(event.pavingOverflowFt3 + event.gardenOverflowFt3, 8);
        expect(event.storedFt3 + event.overflowFt3).toBeCloseTo(event.inflowFt3, 8);
        if (percent === 0) expect(event.storedFt3).toBe(0);
      }
    }
  });

  it("keeps unused garden storage isolated when the paving spills first", () => {
    expect(halfStreetStorm(2.303, 100).overflowFt3).toBe(0);
    const event = halfStreetStorm(2.304, 100);
    expect(event.inflowFt3).toBeLessThan(event.capacityFt3);
    expect(event.pavingOverflowFt3).toBeGreaterThan(0);
    expect(halfStreetStorm(2.416, 100).gardenOverflowFt3).toBe(0);
    expect(halfStreetStorm(2.417, 100).gardenOverflowFt3).toBeGreaterThan(0);
  });

  it.each([NaN, Infinity, -Infinity, -0.01, 20.01])("rejects invalid rainfall %s", (rain) => {
    expect(() => halfStreetStorm(rain, 100)).toThrow(RangeError);
  });

  it.each([NaN, Infinity, -Infinity, -0.01, 100.01])("rejects invalid availability %s", (percent) => {
    expect(() => halfStreetStorm(1, percent)).toThrow(RangeError);
  });
});
