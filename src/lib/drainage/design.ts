import { GI_PRACTICES, SQ_FT_PER_M2 } from "@/lib/agri/gi";
import { MM_PER_INCH } from "@/lib/agri/runoff";
import { MAX_AREA_M2 } from "@/lib/agri/siteBrief";
import { HALF_STREET_LAYOUT } from "@/lib/city/halfStreetLayout";

export const CELLS = ["garden", "paving"] as const;
export const MIN_FT2 = 1000;
export const MAX_FT2 = 435600;
export type Cell = (typeof CELLS)[number];
export const LABEL = { garden: "Rain garden", paving: "Permeable paving" };
export const PRACTICE = { garden: GI_PRACTICES.bioretention, paving: GI_PRACTICES.permeable };

export const LIMITS = {
  rainIn: ["Rain depth", "in", 0, 20],
  durationMin: ["Rain duration", "min", 5, 1440],
  availablePct: ["Storage initially free", "%", 0, 100],
  capturePct: ["Connected runoff entering treatments", "%", 0, 100],
  gardenPct: ["Garden footprint", "%", 0, 100],
  gardenRunon: ["Asphalt to garden", "%", 0, 100],
  gardenDepth: ["Garden storage depth", "in", 0, 72],
  gardenDrain: ["Garden underdrain", "ft³/s", 0, 100],
  pavingPct: ["Paving footprint", "%", 0, 100],
  pavingRunon: ["Asphalt to paving", "%", 0, 100],
  pavingDepth: ["Paving storage depth", "in", 0, 72],
  pavingDrain: ["Paving underdrain", "ft³/s", 0, 100],
  diameterIn: ["Pipe diameter", "in", 1, 120],
  slopePct: ["Pipe slope", "%", 0, 25],
  roughness: ["Manning’s n", "", 0.008, 0.1],
  inletCfs: ["Surface inlet capacity", "ft³/s", 0, 500],
  blockedPct: ["Inlet blocked", "%", 0, 100],
  outfallCfs: ["Downstream flow limit", "ft³/s", 0, 500],
  poolPct: ["Ponding area", "%", 0.1, 100],
  poolBasePct: ["Bottom area / full pool", "%", 0, 100],
  standingIn: ["Water already present", "in", 0, 120],
  alertIn: ["Depth of concern", "in", 0.01, 120],
  crestIn: ["Spill elevation above low point", "in", 0.01, 120],
} as const;

export type Key = keyof typeof LIMITS;
export type Design = Record<Key, number>;
export type Inputs = Record<Key, string>;
export const KEYS = Object.keys(LIMITS) as Key[];
export type Pattern = "uniform" | "burst";

export function depthIn(cell: Cell, storage: "central" | "low" = "central") {
  return Number(((PRACTICE[cell].storageDepthM[storage] * 1000) / MM_PER_INCH).toFixed(6));
}

/** The example is illustrative. No pipe, grade, rainfall timing or low point is surveyed. */
export const EXAMPLE: Design = {
  rainIn: 4,
  durationMin: 120,
  availablePct: 100,
  capturePct: 100,
  ...HALF_STREET_LAYOUT,
  gardenDepth: depthIn("garden"),
  gardenDrain: 0,
  pavingDepth: depthIn("paving"),
  pavingDrain: 0,
  diameterIn: 12,
  slopePct: 0.5,
  roughness: 0.013,
  inletCfs: 2,
  blockedPct: 25,
  outfallCfs: 2,
  poolPct: 20,
  poolBasePct: 100,
  standingIn: 0,
  alertIn: 3,
  crestIn: 6,
};

export function asInputs(d: Design): Inputs {
  return Object.fromEntries(KEYS.map((k) => [k, String(d[k])])) as Inputs;
}

/** No implicit zero for blanks, exponent notation, hex, infinities or trailing units. */
export function decimal(raw: string): number | null {
  const s = raw.trim();
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const value = Number(s);
  return Number.isFinite(value) ? value : null;
}

export function validateDesign(d: Design, areaFt2: number): Partial<Record<Key | "site", string>> {
  const errors: Partial<Record<Key | "site", string>> = {};
  // The map's 10-acre limit is rounded up to the nearest square metre.
  if (!(areaFt2 >= MIN_FT2 && areaFt2 <= MAX_AREA_M2 * SQ_FT_PER_M2)) errors.site = "Use one drainage area of about 1,000 ft² to 10 acres.";
  for (const key of KEYS) {
    const [label, unit, min, max] = LIMITS[key];
    if (!Number.isFinite(d[key]) || d[key] < min || d[key] > max || (key === "durationMin" && !Number.isInteger(d[key]))) {
      errors[key] = `${label} needs ${key === "durationMin" ? "whole minutes from " : ""}${min}–${max} ${unit}.`;
    }
  }
  for (const c of CELLS) {
    if (d[`${c}Pct`] === 0 && (d[`${c}Runon`] > 0 || d[`${c}Drain`] > 0))
      errors[`${c}Pct`] = `Set a ${LABEL[c].toLowerCase()} footprint or remove its connected asphalt and underdrain.`;
    if (d[`${c}Pct`] > 0 && d[`${c}Depth`] === 0) errors[`${c}Depth`] = `Enter positive storage depth for ${LABEL[c].toLowerCase()}.`;
  }
  const asphalt = 100 - d.gardenPct - d.pavingPct;
  if (d.gardenRunon + d.pavingRunon > asphalt + 1e-9)
    errors.pavingRunon = "Footprints and connected asphalt must use at most 100% of the lot. Count each part once.";
  if (d.poolPct > asphalt + 1e-9) errors.poolPct = "Ponding area must fit on the remaining asphalt outside both treatments.";
  if (d.alertIn > d.crestIn) errors.alertIn = "Use a depth of concern at or below the spill elevation.";
  if (d.standingIn > d.crestIn) errors.standingIn = "Starting water depth cannot exceed the spill elevation. Check for unmodeled flooding.";
  return errors;
}

export function readDesign(raw: Inputs, areaFt2: number) {
  const design = Object.fromEntries(KEYS.map((k) => [k, decimal(raw[k]) ?? NaN])) as Design;
  const errors = validateDesign(design, areaFt2);
  return { design: Object.keys(errors).length ? null : design, errors };
}

/** Rain in one-minute increments. The burst concentrates half the rain in the middle fifth. */
export function rainfall(depthInches: number, minutes: number, pattern: Pattern): number[] {
  if (
    !Number.isInteger(minutes) ||
    minutes < 5 ||
    minutes > 1440 ||
    !(depthInches >= 0 && depthInches <= 20) ||
    !["uniform", "burst"].includes(pattern)
  )
    throw new RangeError("Invalid storm.");
  const burst = Math.round(minutes / 5);
  const start = Math.floor((minutes - burst) / 2);
  return Array.from({ length: minutes }, (_, i) =>
    pattern === "uniform" ? depthInches / minutes : depthInches / 2 / (i >= start && i < start + burst ? burst : minutes - burst)
  );
}
