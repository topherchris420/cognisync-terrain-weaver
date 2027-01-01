import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/drr-parity.json";
import { createRng, leadLag } from "./drr";

describe("parity with the DRR browser engine", () => {
  it("draws the same random numbers", () => {
    const rng = createRng(fixture.rng.seed);
    expect([rng.next(), rng.next()]).toEqual(fixture.rng.next);
    expect([rng.int(100), rng.int(100)]).toEqual(fixture.rng.int);
    expect([rng.normal(), rng.normal(), rng.normal()]).toEqual(fixture.rng.normal);
  });

  for (const method of ["lagged", "whitened"] as const) {
    it(`gives the same ${method} scores, lags, filters and corrected chances`, () => {
      const ours = leadLag(fixture.columns.map((c) => Float64Array.from(c)), { ...fixture.options, method });
      const theirs = fixture[method];
      theirs.scores.forEach((score, i) => expect(ours.scores[i]).toBeCloseTo(score, 12));
      expect([...ours.lags]).toEqual(theirs.lags);
      expect(ours.orders).toEqual(theirs.orders);
      theirs.adjusted.forEach((p, i) => expect(ours.adjusted[i]).toBeCloseTo(p, 12));
    });
  }
});
