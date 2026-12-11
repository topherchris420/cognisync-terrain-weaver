/**
 * Relative sheet-and-rill erosion susceptibility, after RUSLE
 * (A = R · K · LS · C · P; Renard et al. 1997, USDA AH-703).
 *
 * Mannahatta reports erosion as a RATIO against a stated baseline at the same
 * place, never as tonnes per hectare. At one site R (rainfall erosivity) and
 * K (soil erodibility) are common to every scenario and cancel; what remains
 * is the effect of slope, cover and practice — the part a land manager can
 * change. An absolute soil-loss figure would require a locally calibrated R
 * and K and would still be an order-of-magnitude estimate. Gullies, tillage
 * erosion and concentrated flow in hollows are outside RUSLE altogether.
 */

import { rusleL, rusleS } from "./terrain";

export interface FactorRange {
  low: number;
  central: number;
  high: number;
}

export interface ManagementOption {
  id: string;
  label: string;
  description: string;
  /** Cover-management factor C. */
  c: FactorRange;
  basis: string;
}

/**
 * Inter-row management in vineyards. C ranges are ASSUMED: they span values
 * reported for European vineyards — Biddoccu et al. (2020), International Soil
 * and Water Conservation Research 8:337–353, found average C from 0.012 to
 * 0.597 across five wine regions, with permanent cover the lowest and
 * temporary or alternate-row covers failing to reach sustainable rates;
 * Panagos et al. (2015, Land Use Policy 48:38–50) used 0.35 as an EU-wide
 * vineyard mean. None is calibrated for Kakheti.
 */
export const VINEYARD_MANAGEMENT: ManagementOption[] = [
  {
    id: "tilled",
    label: "Tilled, bare inter-rows",
    description: "Soil kept bare by cultivation or herbicide through the year.",
    c: { low: 0.3, central: 0.45, high: 0.6 },
    basis: "Upper part of the range reported for European vineyards (Biddoccu et al. 2020; Panagos et al. 2015 mean 0.35).",
  },
  {
    id: "temporary",
    label: "Temporary winter cover",
    description: "A cover crop over winter, cultivated in spring to limit competition for water.",
    c: { low: 0.15, central: 0.25, high: 0.35 },
    basis: "Biddoccu et al. (2020): temporary covers did not reach sustainable erosion rates.",
  },
  {
    id: "alternate",
    label: "Grass in alternate rows",
    description: "Every other inter-row grassed; the others cultivated.",
    c: { low: 0.1, central: 0.18, high: 0.3 },
    basis: "Between bare and permanent cover; Biddoccu et al. (2020) report alternate covers above sustainable rates.",
  },
  {
    id: "mulch",
    label: "Straw or pruning mulch",
    description: "Inter-rows covered with straw or chipped prunings.",
    c: { low: 0.02, central: 0.06, high: 0.12 },
    basis: "Residue cover substantially lowers C; value depends on cover fraction maintained through the storm season.",
  },
  {
    id: "permanent",
    label: "Permanent grass cover",
    description: "Sown or spontaneous grass maintained in every inter-row and mown.",
    c: { low: 0.01, central: 0.04, high: 0.08 },
    basis: "Lowest values in Biddoccu et al. (2020); the best measure for sustainable erosion rates in every region studied.",
  },
];

export interface PracticeOption {
  id: "downslope" | "contour" | "terraced";
  label: string;
  description: string;
}

export const ROW_PRACTICES: PracticeOption[] = [
  { id: "downslope", label: "Rows up and down the slope", description: "No support practice: P = 1." },
  { id: "contour", label: "Rows across the slope", description: "Contour planting; its benefit depends on slope (Wischmeier & Smith 1978)." },
  { id: "terraced", label: "Terraced", description: "Bench terraces with protected risers." },
];

/**
 * Support-practice factor P for contouring by slope, from Wischmeier & Smith
 * (1978), USDA AH-537, Table 14; contouring loses its benefit on steep
 * slopes. Terraces are given the range 0.1–0.3 assumed for well-maintained
 * bench terraces (the exact value depends on terrace spacing and outlets).
 */
export function supportPractice(practice: PracticeOption["id"], slopePercent: number): FactorRange {
  if (practice === "downslope") return { low: 1, central: 1, high: 1 };
  if (practice === "terraced") return { low: 0.1, central: 0.2, high: 0.3 };
  const s = Math.max(0, slopePercent);
  const p = s <= 2 ? 0.6 : s <= 8 ? 0.5 : s <= 12 ? 0.6 : s <= 16 ? 0.7 : s <= 20 ? 0.8 : s <= 25 ? 0.9 : 1.0;
  // AH-537 gives one value per slope class; ±0.1 expresses the spread
  // reported when rows are not exactly on the contour.
  return { low: Math.max(0.4, p - 0.1), central: p, high: Math.min(1, p + 0.1) };
}

/**
 * C for permanent pasture, range and idle land with no appreciable canopy,
 * from ground cover in contact with the soil (Wischmeier & Smith 1978,
 * AH-537, Table 10). "grass" = grass, grass-like plants or decaying litter;
 * "broadleaf" = herbaceous broadleaf plants with little lateral root network.
 * Values between the tabulated covers are interpolated log-linearly.
 */
const TABLE10_COVER = [0, 20, 40, 60, 80, 95];
const TABLE10_GRASS = [0.45, 0.2, 0.1, 0.042, 0.013, 0.003];
const TABLE10_BROADLEAF = [0.45, 0.24, 0.15, 0.09, 0.043, 0.011];

export function groundCoverC(groundCoverPct: number, kind: "grass" | "broadleaf" = "grass"): number {
  const table = kind === "grass" ? TABLE10_GRASS : TABLE10_BROADLEAF;
  const x = Math.min(95, Math.max(0, groundCoverPct));
  for (let i = 1; i < TABLE10_COVER.length; i += 1) {
    if (x <= TABLE10_COVER[i]) {
      const x0 = TABLE10_COVER[i - 1], x1 = TABLE10_COVER[i];
      const t = (x - x0) / (x1 - x0);
      return Math.exp(Math.log(table[i - 1]) + t * (Math.log(table[i]) - Math.log(table[i - 1])));
    }
  }
  return table[table.length - 1];
}

export interface RelativeErosion {
  /** Scenario LS·C·P divided by baseline LS·C·P, central estimate. */
  ratio: number;
  /** Plausible range of the ratio from the C and P ranges (independent extremes). */
  low: number;
  high: number;
}

/**
 * Ratio of a scenario's LS·C·P to a baseline's at the same site. The range
 * pairs the scenario's low with the baseline's high and vice versa, so it is
 * the widest ratio the stated factor ranges allow — deliberately conservative.
 */
export function relativeErosion(
  scenario: { ls: number; c: FactorRange; p: FactorRange },
  baseline: { ls: number; c: FactorRange; p: FactorRange }
): RelativeErosion {
  const s = (k: keyof FactorRange) => scenario.ls * scenario.c[k] * scenario.p[k];
  const b = (k: keyof FactorRange) => baseline.ls * baseline.c[k] * baseline.p[k];
  return { ratio: s("central") / b("central"), low: s("low") / b("high"), high: s("high") / b("low") };
}

/** LS for a uniform slope, combining the RUSLE L and S factors. */
export function lsFactor(slopeDeg: number, slopeLengthM: number): number {
  return rusleL(slopeLengthM, slopeDeg) * rusleS(slopeDeg);
}
