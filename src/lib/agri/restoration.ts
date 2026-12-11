/**
 * Comparing restoration strategies for a degraded, overgrazed hillslope.
 *
 * The comparison is RELATIVE at one hillslope: rainfall erosivity (R), soil
 * erodibility (K) and slope (LS) are the same for every strategy, so the soil
 * loss ratio depends only on cover (C) and support practice (P), and storm
 * runoff only on the TR-55 curve number of the resulting cover. The
 * hillslope itself is illustrative unless real inputs are supplied.
 *
 * Ground cover after establishment, establishment time and cost class are
 * stated assumptions with wide ranges — they vary enormously with climate,
 * seed bank and grazing pressure, and should be replaced by local evidence.
 */

import type { FactorRange } from "./erosion";
import { groundCoverC, relativeErosion, supportPractice } from "./erosion";
import { curveNumber, runoffRangeMm, type CoverClassId } from "./runoff";
import type { HydrologicSoilGroup } from "./soil";

export type StrategyId = "continue" | "rest" | "rest-seed" | "rest-seed-contour" | "shrub-tree";

export interface RestorationStrategy {
  id: StrategyId;
  label: string;
  action: string;
  /** Ground cover after establishment, %. */
  groundCoverPct: FactorRange;
  coverKind: "grass" | "broadleaf";
  /** TR-55 cover class after establishment. */
  tr55: CoverClassId;
  /** Contour structures add a support practice. */
  contour: boolean;
  /** Years until the cover above is plausible. */
  establishYears: [number, number];
  /** Relative cost class; not a price. */
  cost: "none" | "low" | "medium" | "high";
  costDrivers: string;
  risks: string[];
}

export const RESTORATION_STRATEGIES: RestorationStrategy[] = [
  {
    id: "continue",
    label: "Continue current grazing",
    action: "No change: the baseline every option is compared with.",
    groundCoverPct: { low: 15, central: 25, high: 35 },
    coverKind: "grass",
    tr55: "pasture-poor",
    contour: false,
    establishYears: [0, 0],
    cost: "none",
    costDrivers: "None up front; continued soil loss is the cost.",
    risks: ["Gullies keep growing", "Cover can fall further in drought years"],
  },
  {
    id: "rest",
    label: "Rest from grazing",
    action: "Fence out livestock and let vegetation come back on its own.",
    groundCoverPct: { low: 35, central: 55, high: 70 },
    coverKind: "grass",
    tr55: "pasture-fair",
    contour: false,
    establishYears: [2, 5],
    cost: "low",
    costDrivers: "Fencing and lost grazing income.",
    risks: ["A depleted seed bank recovers slowly", "Weedy or invasive species may arrive first"],
  },
  {
    id: "rest-seed",
    label: "Rest and seed natives",
    action: "Fence, then seed a native grass and forb mix into the bare patches.",
    groundCoverPct: { low: 55, central: 75, high: 85 },
    coverKind: "grass",
    tr55: "pasture-good",
    contour: false,
    establishYears: [1, 3],
    cost: "medium",
    costDrivers: "Fencing, seed and drilling or broadcasting.",
    risks: ["Seeding can fail in a dry first year", "Local seed may be scarce"],
  },
  {
    id: "rest-seed-contour",
    label: "Rest, seed and build contour structures",
    action: "Add contour bunds or swales that slow water across the slope, then seed.",
    groundCoverPct: { low: 55, central: 75, high: 85 },
    coverKind: "grass",
    tr55: "pasture-good",
    contour: true,
    establishYears: [1, 3],
    cost: "high",
    costDrivers: "Earthworks and design on top of fencing and seed.",
    risks: ["Structures can breach and concentrate flow in large storms", "Need maintenance"],
  },
  {
    id: "shrub-tree",
    label: "Rest and plant shrubs and trees",
    action: "Fence and plant native shrubs and trees; grass fills in between.",
    groundCoverPct: { low: 35, central: 60, high: 80 },
    // Ground cover under and between the shrubs is grass and litter; the extra
    // protection from the shrub canopy itself is not counted (conservative).
    coverKind: "grass",
    tr55: "brush-fair",
    contour: false,
    establishYears: [5, 15],
    cost: "high",
    costDrivers: "Seedlings, planting labour, guards and watering in early years.",
    risks: ["Seedling losses in drought", "Benefits arrive slowly", "Wrong species for the site can fail entirely"],
  },
];

export interface Hillslope {
  label: string;
  areaHa: number;
  slopePercent: number;
  soilGroup: HydrologicSoilGroup;
  illustrative: boolean;
}

export const ILLUSTRATIVE_HILLSLOPE: Hillslope = {
  label: "Illustrative overgrazed hillslope",
  areaHa: 4,
  slopePercent: 12,
  soilGroup: "C",
  illustrative: true,
};

export interface StrategyOutcome {
  strategy: StrategyId;
  c: FactorRange;
  p: FactorRange;
  /** Soil loss relative to continuing current grazing (1 = no change). */
  soilLossRatio: { central: number; low: number; high: number };
  cn: number;
  /** Storm runoff depth, mm: λ = 0.2 central, range across λ 0.2 / 0.05. */
  runoffMm: { central: number; low: number; high: number };
  runoffM3: number;
}

function coverC(strategy: RestorationStrategy): FactorRange {
  // More cover → lower C, so the low C comes from the high cover.
  return {
    low: groundCoverC(strategy.groundCoverPct.high, strategy.coverKind),
    central: groundCoverC(strategy.groundCoverPct.central, strategy.coverKind),
    high: groundCoverC(strategy.groundCoverPct.low, strategy.coverKind),
  };
}

const NO_PRACTICE: FactorRange = { low: 1, central: 1, high: 1 };

export function compareStrategies(rainfallMm: number, slope: Hillslope = ILLUSTRATIVE_HILLSLOPE): StrategyOutcome[] {
  const baseline = RESTORATION_STRATEGIES[0];
  const baseC = coverC(baseline);
  return RESTORATION_STRATEGIES.map((s) => {
    const c = coverC(s);
    const p = s.contour ? supportPractice("contour", slope.slopePercent) : NO_PRACTICE;
    const ratio = relativeErosion({ ls: 1, c, p }, { ls: 1, c: baseC, p: NO_PRACTICE });
    const cn = curveNumber(s.tr55, slope.soilGroup);
    const range = runoffRangeMm(rainfallMm, cn);
    return {
      strategy: s.id,
      c,
      p,
      soilLossRatio: { central: ratio.ratio, low: ratio.low, high: ratio.high },
      cn,
      runoffMm: { central: range.lambda020, low: range.low, high: range.high },
      runoffM3: (range.lambda020 / 1000) * slope.areaHa * 10_000,
    };
  });
}
