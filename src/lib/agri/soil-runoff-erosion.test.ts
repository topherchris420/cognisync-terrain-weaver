import { describe, expect, it } from "vitest";
import { epicErodibility, hydrologicSoilGroup, normalizeTexture, textureClass } from "./soil";
import {
  cnForLambda005,
  compositeRunoffM3,
  curveNumber,
  curveNumberRunoffMm,
  MM_PER_INCH,
  retentionMm,
  runoffRangeMm,
  TR55_CLASSES,
} from "./runoff";
import { curveNumberRunoffMm as h2Runoff } from "@/lib/validation/experiments/hydrology";
import { groundCoverC, relativeErosion, supportPractice, VINEYARD_MANAGEMENT } from "./erosion";

describe("USDA texture triangle", () => {
  it.each([
    [{ sand: 40, silt: 40, clay: 20 }, "loam"],
    [{ sand: 20, silt: 65, clay: 15 }, "silt loam"],
    [{ sand: 5, silt: 90, clay: 5 }, "silt"],
    [{ sand: 92, silt: 5, clay: 3 }, "sand"],
    [{ sand: 82, silt: 12, clay: 6 }, "loamy sand"],
    [{ sand: 65, silt: 25, clay: 10 }, "sandy loam"],
    [{ sand: 30, silt: 35, clay: 35 }, "clay loam"],
    [{ sand: 10, silt: 55, clay: 35 }, "silty clay loam"],
    [{ sand: 60, silt: 13, clay: 27 }, "sandy clay loam"],
    [{ sand: 50, silt: 10, clay: 40 }, "sandy clay"],
    [{ sand: 5, silt: 50, clay: 45 }, "silty clay"],
    [{ sand: 20, silt: 20, clay: 60 }, "clay"],
  ] as const)("%o → %s", (t, cls) => {
    expect(textureClass(t)).toBe(cls);
  });

  it("normalizes near-100 sums and rejects nonsense", () => {
    const n = normalizeTexture({ sand: 41, silt: 41, clay: 21 });
    expect(n.sand + n.silt + n.clay).toBeCloseTo(100, 9);
    expect(() => normalizeTexture({ sand: 10, silt: 10, clay: 10 })).toThrow();
  });
});

describe("hydrologic soil group from texture (HYSOGs250m rules)", () => {
  it("follows Ross et al. (2018) and reports the USDA alternative as a range", () => {
    expect(hydrologicSoilGroup("sand").central).toBe("A");
    expect(hydrologicSoilGroup("loamy sand").central).toBe("B");
    expect(hydrologicSoilGroup("sandy loam").central).toBe("B");
    expect(hydrologicSoilGroup("loam")).toEqual({ central: "C", range: ["B", "C"] });
    expect(hydrologicSoilGroup("clay loam").central).toBe("C");
    expect(hydrologicSoilGroup("clay").central).toBe("D");
  });
});

describe("EPIC soil erodibility", () => {
  it("is higher for silty soils than for sands and falls with organic carbon", () => {
    const silt = epicErodibility({ sand: 10, silt: 75, clay: 15 }, 1);
    const sand = epicErodibility({ sand: 90, silt: 6, clay: 4 }, 1);
    expect(silt).toBeGreaterThan(sand);
    expect(epicErodibility({ sand: 10, silt: 75, clay: 15 }, 3)).toBeLessThan(silt);
    // SI units (t·ha·h·ha⁻¹·MJ⁻¹·mm⁻¹): plausible agricultural range.
    expect(silt).toBeGreaterThan(0.02);
    expect(silt).toBeLessThan(0.08);
  });
});

describe("TR-55 curve number runoff", () => {
  it("reproduces the TR-55 worked value: P = 5 in, CN = 75 → Q ≈ 2.45 in", () => {
    const q = curveNumberRunoffMm(5 * MM_PER_INCH, 75) / MM_PER_INCH;
    expect(q).toBeCloseTo(2.45, 2);
  });

  it("is zero below initial abstraction and agrees with the hydrology experiment's implementation", () => {
    const ia = 0.2 * retentionMm(80);
    expect(curveNumberRunoffMm(ia * 0.99, 80)).toBe(0);
    for (const p of [5, 25, 60, 120]) for (const cn of [61, 75, 89, 98]) expect(curveNumberRunoffMm(p, cn)).toBeCloseTo(h2Runoff(p, cn), 9);
  });

  it("converts CN to λ = 0.05 by Hawkins et al. (2002) and brackets small storms", () => {
    expect(cnForLambda005(75)).toBeLessThan(75);
    const r = runoffRangeMm(20, 75);
    expect(r.lambda005).toBeGreaterThan(r.lambda020); // smaller Ia → more runoff from small storms
    expect(r.low).toBeLessThanOrEqual(r.high);
  });

  it("carries TR-55 table values", () => {
    expect(curveNumber("impervious", "C")).toBe(98);
    expect(curveNumber("pasture-poor", "C")).toBe(86);
    expect(curveNumber("woods-good", "B")).toBe(55);
    for (const c of Object.values(TR55_CLASSES)) {
      expect(c.cn.A).toBeLessThanOrEqual(c.cn.B);
      expect(c.cn.B).toBeLessThanOrEqual(c.cn.C);
      expect(c.cn.C).toBeLessThanOrEqual(c.cn.D);
    }
  });

  it("sums patch runoff instead of averaging curve numbers", () => {
    const patches = [
      { areaM2: 5000, cn: 98 },
      { areaM2: 5000, cn: 61 },
    ];
    const summed = compositeRunoffM3(25, patches);
    const averaged = (curveNumberRunoffMm(25, 79.5) / 1000) * 10000;
    expect(summed).toBeGreaterThan(averaged); // averaged CN hides the paved area's runoff
  });
});

describe("relative erosion factors", () => {
  it("uses AH-537 Table 10 values at tabulated covers and decreases with cover", () => {
    expect(groundCoverC(0)).toBeCloseTo(0.45, 9);
    expect(groundCoverC(60)).toBeCloseTo(0.042, 9);
    expect(groundCoverC(95, "broadleaf")).toBeCloseTo(0.011, 9);
    expect(groundCoverC(50)).toBeLessThan(groundCoverC(40));
    expect(groundCoverC(50)).toBeGreaterThan(groundCoverC(60));
  });

  it("gives AH-537 Table 14 contour factors", () => {
    expect(supportPractice("contour", 5).central).toBe(0.5);
    expect(supportPractice("contour", 10).central).toBe(0.6);
    expect(supportPractice("contour", 30).central).toBe(1);
    expect(supportPractice("downslope", 10)).toEqual({ low: 1, central: 1, high: 1 });
  });

  it("reports a widest-case ratio that brackets the central ratio", () => {
    const tilled = VINEYARD_MANAGEMENT.find((m) => m.id === "tilled")!;
    const permanent = VINEYARD_MANAGEMENT.find((m) => m.id === "permanent")!;
    const one = { low: 1, central: 1, high: 1 };
    const r = relativeErosion({ ls: 2, c: permanent.c, p: one }, { ls: 2, c: tilled.c, p: one });
    expect(r.ratio).toBeCloseTo(permanent.c.central / tilled.c.central, 9);
    expect(r.low).toBeLessThan(r.ratio);
    expect(r.high).toBeGreaterThan(r.ratio);
  });
});
