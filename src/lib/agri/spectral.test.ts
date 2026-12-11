import { describe, expect, it } from "vitest";
import {
  decodeIndex,
  encodeIndex,
  evi,
  INDEX_CODEC,
  INDEX_META,
  isClearPixel,
  ndmi,
  ndre,
  ndvi,
  normalizedDifference,
  quantileSorted,
  reflectance,
  savi,
  sentinel2Offset,
  summarize,
} from "./spectral";

describe("Sentinel-2 L2A reflectance", () => {
  it("applies the per-item scale and the processing-baseline 04.00 offset", () => {
    // PB ≥ 04.00: reflectance = DN × 0.0001 − 0.1.
    expect(reflectance(3000, 0.0001, -0.1)).toBeCloseTo(0.2, 12);
    // Older baselines carry no offset.
    expect(reflectance(3000, 0.0001, 0)).toBeCloseTo(0.3, 12);
  });

  it("treats DN 0 as no data", () => {
    expect(reflectance(0, 0.0001, -0.1)).toBeNaN();
  });

  it("matters: ignoring the offset biases NDVI", () => {
    const red = 1600; // DN
    const nir = 4000;
    const right = ndvi(reflectance(nir, 1e-4, -0.1), reflectance(red, 1e-4, -0.1));
    const wrong = ndvi(reflectance(nir, 1e-4, 0), reflectance(red, 1e-4, 0));
    expect(right).toBeCloseTo((0.3 - 0.06) / (0.3 + 0.06), 12);
    expect(right - wrong).toBeGreaterThan(0.2);
  });
});

describe("Sentinel-2 offset decision", () => {
  const band = { scale: 0.0001, offset: -0.1 };

  it("does not apply the offset twice when Earth Search already applied it", () => {
    const d = sentinel2Offset({ "s2:processing_baseline": "05.09", "earthsearch:boa_offset_applied": true }, band);
    expect(d.offset).toBe(0);
    expect(d.basis).toBe("already-applied");
    expect(d.metadataDisagrees).toBe(true);
    // Field-median red DN 503 on S2B_38TNM_20230625 stays a valid reflectance.
    expect(reflectance(503, d.scale, d.offset)).toBeCloseTo(0.0503, 9);
  });

  it("uses the metadata offset for unshifted PB ≥ 04.00 scenes and 0 for older ones", () => {
    expect(sentinel2Offset({ "s2:processing_baseline": "04.00", "earthsearch:boa_offset_applied": false }, band).offset).toBe(-0.1);
    expect(sentinel2Offset({ "s2:processing_baseline": "02.14" }, { scale: 0.0001, offset: 0 }).offset).toBe(0);
    expect(sentinel2Offset({ "s2:processing_baseline": "04.00" }, undefined)).toMatchObject({ offset: -0.1, basis: "baseline-default" });
  });
});

describe("indices", () => {
  it("computes hand-checked values", () => {
    expect(ndvi(0.4, 0.1)).toBeCloseTo(0.6, 12);
    expect(ndmi(0.4, 0.2)).toBeCloseTo(1 / 3, 12);
    expect(ndre(0.4, 0.2)).toBeCloseTo(1 / 3, 12);
    expect(savi(0.4, 0.1)).toBeCloseTo((1.5 * 0.3) / 1.0, 12);
    expect(evi(0.4, 0.1, 0.05)).toBeCloseTo((2.5 * 0.3) / (0.4 + 0.6 - 0.375 + 1), 12);
  });

  it("refuses non-positive reflectance instead of inventing a value", () => {
    expect(normalizedDifference(0.3, 0)).toBeNaN();
    expect(normalizedDifference(-0.01, 0.2)).toBeNaN();
    expect(ndvi(NaN, 0.1)).toBeNaN();
  });

  it("says what every index does not show", () => {
    for (const meta of Object.values(INDEX_META)) {
      expect(meta.doesNotIndicate.length).toBeGreaterThan(20);
      expect(meta.reference.length).toBeGreaterThan(10);
    }
    expect(INDEX_META.ndvi.doesNotIndicate.toLowerCase()).toContain("disease");
  });
});

describe("scene classification mask", () => {
  it("keeps only vegetation and bare soil", () => {
    expect(isClearPixel(4)).toBe(true);
    expect(isClearPixel(5)).toBe(true);
    for (const c of [0, 1, 2, 3, 6, 7, 8, 9, 10, 11]) expect(isClearPixel(c)).toBe(false);
  });
});

describe("summaries", () => {
  it("uses type-7 quantiles", () => {
    expect(quantileSorted([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantileSorted([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.1)).toBeCloseTo(1.9, 12);
  });

  it("drops non-finite values", () => {
    const s = summarize([0.1, NaN, 0.3, 0.2, Infinity]);
    expect(s.n).toBe(3);
    expect(s.median).toBeCloseTo(0.2, 12);
  });
});

describe("index codec", () => {
  it("round-trips within half a quantisation step and reserves 0 for masked", () => {
    const step = (INDEX_CODEC.max - INDEX_CODEC.min) / (INDEX_CODEC.levels - 1);
    for (let v = INDEX_CODEC.min; v <= INDEX_CODEC.max; v += 0.0137) {
      const code = encodeIndex(v);
      expect(code).toBeGreaterThanOrEqual(1);
      expect(code).toBeLessThanOrEqual(255);
      expect(Math.abs(decodeIndex(code) - v)).toBeLessThanOrEqual(step / 2 + 1e-12);
    }
    expect(encodeIndex(NaN)).toBe(0);
    expect(decodeIndex(0)).toBeNaN();
  });
});
