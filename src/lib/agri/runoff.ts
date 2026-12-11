/**
 * Event runoff with the NRCS curve-number method (USDA SCS TR-55, 1986).
 *
 * The curve number is an empirical, watershed-scale relationship between a
 * storm's rainfall depth and its direct runoff depth. It is a reference
 * model, not an observation of any field here. Two documented limits matter
 * for the demonstrations:
 *
 * - TR-55 states the method is less accurate when runoff is below 0.5 in
 *   (12.7 mm); small-storm results on pervious land are the least reliable.
 * - The initial abstraction ratio λ = Ia/S = 0.2 is a convention. Analyses of
 *   rainfall–runoff data (Woodward, Hawkins et al. 2003) found λ ≈ 0.05 fits
 *   better; switching changes runoff from moderate storms materially. Both
 *   are reported, as a structural uncertainty, rather than picking one.
 */

import type { HydrologicSoilGroup } from "./soil";

export const MM_PER_INCH = 25.4;
/** TR-55: below this runoff depth the curve-number method is less accurate. */
export const TR55_LOW_ACCURACY_RUNOFF_MM = 0.5 * MM_PER_INCH;

/** Potential maximum retention S (mm) for a curve number. */
export function retentionMm(cn: number): number {
  if (!(cn > 0 && cn <= 100)) throw new RangeError(`Curve number ${cn} is outside (0, 100]`);
  return 25400 / cn - 254;
}

/**
 * Direct runoff depth Q (mm) for rainfall P (mm):
 * Q = (P − λS)² / (P − λS + S) for P > λS, else 0. With λ = 0.2 this is
 * TR-55 eq. 2-3, (P − 0.2S)² / (P + 0.8S).
 */
export function curveNumberRunoffMm(rainfallMm: number, cn: number, lambda = 0.2): number {
  if (!(rainfallMm >= 0)) throw new RangeError("Rainfall must be a non-negative depth in mm");
  const s = retentionMm(cn);
  const ia = lambda * s;
  if (rainfallMm <= ia) return 0;
  return (rainfallMm - ia) ** 2 / (rainfallMm - ia + s);
}

/**
 * Converts a λ = 0.2 curve number to its λ = 0.05 equivalent
 * (Woodward, Hawkins et al. 2003): CN₀.₀₅ = 100 / (1.879 (100/CN₀.₂ − 1)^1.15 + 1).
 */
export function cnForLambda005(cn020: number): number {
  if (cn020 >= 100) return 100;
  return 100 / (1.879 * Math.pow(100 / cn020 - 1, 1.15) + 1);
}

/** Runoff under both abstraction conventions, low to high. */
export function runoffRangeMm(rainfallMm: number, cn: number): { lambda020: number; lambda005: number; low: number; high: number } {
  const lambda020 = curveNumberRunoffMm(rainfallMm, cn, 0.2);
  const lambda005 = curveNumberRunoffMm(rainfallMm, cnForLambda005(cn), 0.05);
  return { lambda020, lambda005, low: Math.min(lambda020, lambda005), high: Math.max(lambda020, lambda005) };
}

/** Runoff depth (mm) over an area (m²) → volume (m³). 1 mm on 1 m² is 1 litre. */
export function depthToVolumeM3(depthMm: number, areaM2: number): number {
  return (depthMm / 1000) * areaM2;
}

export type CoverClassId =
  | "impervious"
  | "fallow-bare"
  | "row-straight-poor"
  | "row-straight-good"
  | "row-contoured-poor"
  | "row-contoured-good"
  | "orchard-poor"
  | "orchard-fair"
  | "orchard-good"
  | "pasture-poor"
  | "pasture-fair"
  | "pasture-good"
  | "meadow"
  | "brush-poor"
  | "brush-fair"
  | "brush-good"
  | "woods-poor"
  | "woods-fair"
  | "woods-good"
  | "open-space-good";

export interface CoverClass {
  id: CoverClassId;
  label: string;
  /** TR-55 table and row the numbers come from. */
  source: string;
  /** Curve numbers for hydrologic soil groups A, B, C, D (λ = 0.2, AMC II). */
  cn: Record<HydrologicSoilGroup, number>;
}

const cls = (id: CoverClassId, label: string, source: string, a: number, b: number, c: number, d: number): CoverClass => ({
  id,
  label,
  source,
  cn: { A: a, B: b, C: c, D: d },
});

/** USDA SCS (1986) TR-55, Tables 2-2a, 2-2b and 2-2c. */
export const TR55_CLASSES: Record<CoverClassId, CoverClass> = {
  impervious: cls("impervious", "Paved parking lots, roofs, driveways", "TR-55 Table 2-2a", 98, 98, 98, 98),
  "open-space-good": cls("open-space-good", "Open space, grass cover > 75%", "TR-55 Table 2-2a", 39, 61, 74, 80),
  "fallow-bare": cls("fallow-bare", "Fallow, bare soil", "TR-55 Table 2-2b", 77, 86, 91, 94),
  "row-straight-poor": cls("row-straight-poor", "Row crops, straight row, poor condition", "TR-55 Table 2-2b", 72, 81, 88, 91),
  "row-straight-good": cls("row-straight-good", "Row crops, straight row, good condition", "TR-55 Table 2-2b", 67, 78, 85, 89),
  "row-contoured-poor": cls("row-contoured-poor", "Row crops, contoured, poor condition", "TR-55 Table 2-2b", 70, 79, 84, 88),
  "row-contoured-good": cls("row-contoured-good", "Row crops, contoured, good condition", "TR-55 Table 2-2b", 65, 75, 82, 86),
  "orchard-poor": cls("orchard-poor", "Woods–grass combination (orchard or tree farm), poor", "TR-55 Table 2-2c", 57, 73, 82, 86),
  "orchard-fair": cls("orchard-fair", "Woods–grass combination (orchard or tree farm), fair", "TR-55 Table 2-2c", 43, 65, 76, 82),
  "orchard-good": cls("orchard-good", "Woods–grass combination (orchard or tree farm), good", "TR-55 Table 2-2c", 32, 58, 72, 79),
  "pasture-poor": cls("pasture-poor", "Pasture or range, poor (< 50% ground cover or heavily grazed)", "TR-55 Table 2-2c", 68, 79, 86, 89),
  "pasture-fair": cls("pasture-fair", "Pasture or range, fair (50–75% ground cover)", "TR-55 Table 2-2c", 49, 69, 79, 84),
  "pasture-good": cls("pasture-good", "Pasture or range, good (> 75% cover, lightly grazed)", "TR-55 Table 2-2c", 39, 61, 74, 80),
  meadow: cls("meadow", "Meadow, continuous grass, protected from grazing", "TR-55 Table 2-2c", 30, 58, 71, 78),
  "brush-poor": cls("brush-poor", "Brush–weed–grass mixture, poor (< 50% cover)", "TR-55 Table 2-2c", 48, 67, 77, 83),
  "brush-fair": cls("brush-fair", "Brush–weed–grass mixture, fair (50–75% cover)", "TR-55 Table 2-2c", 35, 56, 70, 77),
  "brush-good": cls("brush-good", "Brush–weed–grass mixture, good (> 75% cover)", "TR-55 Table 2-2c", 30, 48, 65, 73),
  "woods-poor": cls("woods-poor", "Woods, poor (litter destroyed by grazing or burning)", "TR-55 Table 2-2c", 45, 66, 77, 83),
  "woods-fair": cls("woods-fair", "Woods, fair (grazed but not burned)", "TR-55 Table 2-2c", 36, 60, 73, 79),
  "woods-good": cls("woods-good", "Woods, good (protected, litter covers the soil)", "TR-55 Table 2-2c", 30, 55, 70, 77),
};

export function curveNumber(cover: CoverClassId, group: HydrologicSoilGroup): number {
  return TR55_CLASSES[cover].cn[group];
}

/**
 * Area-weighted runoff from several cover patches. Runoff is computed per
 * patch and then summed — NOT from an area-weighted curve number, which
 * TR-55 warns underestimates runoff when impervious and pervious areas are
 * mixed, because the curve-number relationship is non-linear.
 */
export function compositeRunoffM3(
  rainfallMm: number,
  patches: Array<{ areaM2: number; cn: number }>,
  lambda = 0.2
): number {
  return patches.reduce((sum, patch) => {
    const cn = lambda === 0.05 ? cnForLambda005(patch.cn) : patch.cn;
    return sum + depthToVolumeM3(curveNumberRunoffMm(rainfallMm, cn, lambda), patch.areaM2);
  }, 0);
}
