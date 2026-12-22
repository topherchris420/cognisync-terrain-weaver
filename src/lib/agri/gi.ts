/**
 * Storage-capture model for green infrastructure retrofitted into a surface
 * parking lot.
 *
 * Each practice has a footprint carved out of the asphalt, an effective
 * storage depth (ponding plus pore space in media or stone), and a loading
 * ratio: how many square metres of the remaining asphalt drain to each square
 * metre of practice. Runoff from asphalt uses the TR-55 curve number for
 * impervious surfaces (98). A practice captures inflow until its storage is
 * full and the rest overflows to the sewer. Over a daily rainfall record the
 * storage drains linearly over the practice's drawdown time.
 *
 * This is a planning screen, not a design: it ignores inflow rates within a
 * storm, clogging, underdrains, frozen ground, and site soils. Costs are wide
 * published ranges, converted from USD per square foot.
 */

import type { FactorRange } from "./erosion";
import { curveNumberRunoffMm, MM_PER_INCH } from "./runoff";

export const IMPERVIOUS_CN = 98;
export const SQ_FT_PER_M2 = 10.763910417;

export type GiPracticeId = "bioretention" | "permeable" | "tree-trench";

export interface GiPractice {
  id: GiPracticeId;
  label: string;
  description: string;
  /** Effective storage depth per m² of footprint, m. */
  storageDepthM: FactorRange;
  /** Maximum asphalt area draining to each m² of footprint that design guidance usually allows. */
  maxLoadingRatio: number;
  /** Hours for full storage to drain. */
  drawdownHours: number;
  /** Construction cost, USD per m² of footprint. */
  costPerM2: FactorRange;
  costSources: string[];
}

const usdPerSqFt = (low: number, central: number, high: number): FactorRange => ({
  low: low * SQ_FT_PER_M2,
  central: central * SQ_FT_PER_M2,
  high: high * SQ_FT_PER_M2,
});

export const GI_PRACTICES: Record<GiPracticeId, GiPractice> = {
  bioretention: {
    id: "bioretention",
    label: "Bioretention",
    description: "Planted depressions with engineered soil that hold and soak in runoff from the surrounding asphalt.",
    // 0.15–0.30 m ponding + 0.45–0.9 m media at ~0.2–0.3 effective porosity.
    storageDepthM: { low: 0.24, central: 0.33, high: 0.5 },
    maxLoadingRatio: 15,
    drawdownHours: 48,
    costPerM2: usdPerSqFt(10, 18, 40),
    costSources: [
      "Headwaters Economics (2022), Green Infrastructure Cost Comparison: bioretention ~$18/ft².",
      "City of Wentzville, MO, stormwater BMP guidance: commercial bioretention $10–40/ft².",
    ],
  },
  permeable: {
    id: "permeable",
    label: "Permeable pavement",
    description: "Porous asphalt or permeable pavers over a stone reservoir; parking stays usable.",
    // 0.2–0.45 m stone reservoir at ~0.4 porosity.
    storageDepthM: { low: 0.08, central: 0.12, high: 0.18 },
    maxLoadingRatio: 2,
    drawdownHours: 48,
    costPerM2: usdPerSqFt(5.32, 18.25, 57.35),
    costSources: [
      "Wisconsin Sea Grant: porous asphalt ~$5.32/ft², permeable interlocking pavers ~$9.05/ft².",
      "Headwaters Economics (2022): permeable pavement ~$18.25/ft².",
      "Georgia coastal pilot projects: permeable pavement $11.28–57.35/ft².",
    ],
  },
  "tree-trench": {
    id: "tree-trench",
    label: "Tree trench",
    description: "A line of trees in a connected stone or soil trench that takes runoff from the curb line.",
    storageDepthM: { low: 0.2, central: 0.3, high: 0.4 },
    maxLoadingRatio: 10,
    drawdownHours: 72,
    costPerM2: usdPerSqFt(10, 12.5, 15),
    costSources: ["University of New Mexico GARDB fact sheet, after Lancaster PA and Syracuse NY: $10–15/ft² plus about $850 per tree."],
  },
};

/** Footprint of a tree per tree trench for the per-tree cost, m² (assumed). */
export const TREE_SPACING_M2 = 9;
export const COST_PER_TREE_USD = 850;

export interface GiAllocation {
  practice: GiPracticeId;
  /** Footprint as a share of the lot. */
  footprintShare: number;
  /** Asphalt m² draining to each m² of footprint (capped by the practice maximum). */
  loadingRatio: number;
}

export interface GiLotResult {
  lotAreaM2: number;
  rainfallMm: number;
  /** Runoff from the untouched lot, m³. */
  baselineRunoffM3: number;
  /** Runoff reaching the sewer after the retrofit, m³. */
  retrofitRunoffM3: number;
  reductionShare: number;
  perPractice: Array<{
    practice: GiPracticeId;
    footprintM2: number;
    contributingM2: number;
    storageM3: number;
    inflowM3: number;
    capturedM3: number;
  }>;
  /** Asphalt that drains to no practice, m². */
  untreatedM2: number;
  warnings: string[];
}

function storageDepth(practice: GiPractice, which: keyof FactorRange): number {
  return practice.storageDepthM[which];
}

/**
 * Single-storm capture with empty storage. Each practice receives rain on its
 * own footprint plus runoff from its contributing asphalt; the contributing
 * areas are taken from the remaining asphalt in allocation order and cannot
 * exceed it.
 */
export function stormCapture(
  lotAreaM2: number,
  rainfallMm: number,
  allocations: GiAllocation[],
  storage: keyof FactorRange = "central"
): GiLotResult {
  const warnings: string[] = [];
  const asphaltRunoffMm = curveNumberRunoffMm(rainfallMm, IMPERVIOUS_CN);
  const totalFootprintShare = allocations.reduce((s, a) => s + a.footprintShare, 0);
  if (totalFootprintShare > 1) throw new RangeError("Footprints exceed the lot.");
  let remainingAsphalt = lotAreaM2 * (1 - totalFootprintShare);
  const perPractice: GiLotResult["perPractice"] = [];
  for (const a of allocations) {
    const practice = GI_PRACTICES[a.practice];
    const footprintM2 = a.footprintShare * lotAreaM2;
    const ratio = Math.min(a.loadingRatio, practice.maxLoadingRatio);
    if (a.loadingRatio > practice.maxLoadingRatio)
      warnings.push(`${practice.label}: loading ratio capped at ${practice.maxLoadingRatio}:1, a common design limit.`);
    const contributingM2 = Math.min(remainingAsphalt, footprintM2 * ratio);
    remainingAsphalt -= contributingM2;
    const storageM3 = footprintM2 * storageDepth(practice, storage);
    const inflowM3 = (contributingM2 * asphaltRunoffMm + footprintM2 * rainfallMm) / 1000;
    perPractice.push({ practice: a.practice, footprintM2, contributingM2, storageM3, inflowM3, capturedM3: Math.min(inflowM3, storageM3) });
  }
  const baselineRunoffM3 = (lotAreaM2 * asphaltRunoffMm) / 1000;
  const overflow = perPractice.reduce((s, p) => s + (p.inflowM3 - p.capturedM3), 0);
  const retrofitRunoffM3 = (remainingAsphalt * asphaltRunoffMm) / 1000 + overflow;
  return {
    lotAreaM2,
    rainfallMm,
    baselineRunoffM3,
    retrofitRunoffM3,
    reductionShare: baselineRunoffM3 > 0 ? 1 - retrofitRunoffM3 / baselineRunoffM3 : 0,
    perPractice,
    untreatedM2: remainingAsphalt,
    warnings,
  };
}

export interface LongTermCapture {
  years: number;
  rainDays: number;
  baselineRunoffM3: number;
  retrofitRunoffM3: number;
  /** Share of the record's runoff volume kept out of the sewer. */
  captureShare: number;
  /** Days on which at least one practice overflowed. */
  overflowDays: number;
}

/**
 * Continuous daily simulation over a rainfall record. Storage carries over
 * between days and drains linearly over each practice's drawdown time.
 * Daily totals hide within-storm intensity, so capture of short intense
 * bursts is likely overstated; treat the share as an upper screen.
 *
 * A missing day cannot be replayed: any non-finite depth makes the volumes,
 * share and overflow count NaN instead of passing as a dry day.
 */
export function longTermCapture(
  lotAreaM2: number,
  dailyRainMm: number[],
  allocations: GiAllocation[],
  storage: keyof FactorRange = "central"
): LongTermCapture {
  if (!dailyRainMm.every(Number.isFinite)) {
    const unknown = Number.NaN;
    return { years: dailyRainMm.length / 365.25, rainDays: unknown, baselineRunoffM3: unknown, retrofitRunoffM3: unknown, captureShare: unknown, overflowDays: unknown };
  }
  const stored = allocations.map(() => 0);
  let baseline = 0;
  let retrofit = 0;
  let overflowDays = 0;
  let rainDays = 0;
  for (const rain of dailyRainMm) {
    if (rain > 0) rainDays += 1;
    const r = stormCapture(lotAreaM2, Math.max(0, rain), allocations, storage);
    baseline += r.baselineRunoffM3;
    let dayRunoff = (r.untreatedM2 * curveNumberRunoffMm(Math.max(0, rain), IMPERVIOUS_CN)) / 1000;
    let overflowed = false;
    r.perPractice.forEach((p, i) => {
      const room = p.storageM3 - stored[i];
      const captured = Math.min(room, p.inflowM3);
      stored[i] += captured;
      const spill = p.inflowM3 - captured;
      if (spill > 1e-9) overflowed = true;
      dayRunoff += spill;
      const practice = GI_PRACTICES[p.practice];
      stored[i] = Math.max(0, stored[i] - p.storageM3 * Math.min(1, 24 / practice.drawdownHours));
    });
    if (overflowed) overflowDays += 1;
    retrofit += dayRunoff;
  }
  return {
    years: dailyRainMm.length / 365.25,
    rainDays,
    baselineRunoffM3: baseline,
    retrofitRunoffM3: retrofit,
    captureShare: baseline > 0 ? 1 - retrofit / baseline : 0,
    overflowDays,
  };
}

export interface GiCost {
  practice: GiPracticeId;
  usd: FactorRange;
}

export function retrofitCost(lotAreaM2: number, allocations: GiAllocation[]): { items: GiCost[]; total: FactorRange } {
  const items = allocations.map((a) => {
    const practice = GI_PRACTICES[a.practice];
    const footprint = a.footprintShare * lotAreaM2;
    const trees = a.practice === "tree-trench" ? Math.max(1, Math.round(footprint / TREE_SPACING_M2)) * COST_PER_TREE_USD : 0;
    return {
      practice: a.practice,
      usd: {
        low: footprint * practice.costPerM2.low + trees,
        central: footprint * practice.costPerM2.central + trees,
        high: footprint * practice.costPerM2.high + trees,
      },
    };
  });
  const total = items.reduce(
    (t, i) => ({ low: t.low + i.usd.low, central: t.central + i.usd.central, high: t.high + i.usd.high }),
    { low: 0, central: 0, high: 0 }
  );
  return { items, total };
}

/**
 * The design storm used by New York City's 2010 Green Infrastructure Plan:
 * manage the first inch of rainfall on impervious surfaces.
 */
export const NYC_FIRST_INCH_MM = MM_PER_INCH;
