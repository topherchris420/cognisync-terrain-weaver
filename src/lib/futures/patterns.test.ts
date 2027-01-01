import { describe, expect, it } from "vitest";
import { createRng } from "./drr";
import { expectedFalseAlarms, fold, leadLagControls, noiseLine, prepare, sameDay } from "./patterns";

const wave = (period: number, n: number, noise: number, seed: number) => {
  const rng = createRng(seed);
  return Float64Array.from({ length: n }, (_, t) => Math.cos((2 * Math.PI * t) / period) + noise * rng.normal());
};

describe("fold", () => {
  const values = wave(14.77, 3000, 1.5, 4);

  it("finds a rhythm at its own period and not at a wrong one", () => {
    const line = noiseLine(values, 14.77, 99, 1);
    expect(fold(values, 14.77).explained).toBeGreaterThan(line);
    expect(fold(values, 11.3).explained).toBeLessThan(noiseLine(values, 11.3, 99, 1));
  });

  it("gives every petal its own days, and they agree only when the rhythm is real", () => {
    const real = fold(values, 14.77);
    const wrong = fold(values, 11.3);
    expect(real.petals).toHaveLength(6);
    expect(real.agreement).toBeGreaterThan(0.6);
    expect(wrong.agreement).toBeLessThan(0.4);
  });

  it("does not mistake a record with memory for one with a rhythm", () => {
    const rng = createRng(9);
    let last = 0;
    const red = Float64Array.from({ length: 4000 }, () => (last = 0.9 * last + rng.normal()));
    const beats = [20, 47, 90, 133, 210, 365.25].filter((p) => fold(red, p).explained > noiseLine(red, p, 99, 2));
    expect(beats.length).toBeLessThanOrEqual(1);
  });

  it("says nothing about a flat record", () => {
    expect(fold(new Float64Array(100).fill(3), 7).explained).toBe(0);
  });
});

describe("prepare", () => {
  it("removes a trend and the year so two seasonal records do not look linked", () => {
    const n = 3650;
    const rng = createRng(2);
    const seasonal = (noise: number) => Float64Array.from({ length: n }, (_, t) => 0.001 * t + 3 * Math.sin((2 * Math.PI * t) / 365.25) + noise * rng.normal());
    const a = seasonal(1);
    const b = seasonal(1);
    expect(sameDay([a, b], 0, 1).r).toBeGreaterThan(0.6);
    expect(Math.abs(sameDay([prepare(a), prepare(b)], 0, 1).r)).toBeLessThan(0.05);
  });
});

describe("controls", () => {
  it("finds the planted delay and stays quiet on unrelated records", () => {
    const c = leadLagControls({ runs: 10, days: 1200, shuffles: 49, seed: 1 });
    expect(c.planted.whitened).toBeGreaterThanOrEqual(9);
    expect(c.empty.whitened).toBeLessThanOrEqual(2);
  });

  it("counts how many tries would look real by luck", () => {
    expect(expectedFalseAlarms(1)).toBeCloseTo(0.05);
    expect(expectedFalseAlarms(40)).toBeCloseTo(2);
  });
});
