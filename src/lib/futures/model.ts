/**
 * The scenario arithmetic of the urban futures lab.
 *
 * A future is a set of shares applied to things that were counted. There is
 * no forecast here: nothing says any of this will be built, and every result
 * is a low and a high end whose reason is written next to it. Futures share
 * one curb and one set of roofs, so they have to give something up.
 */
import { curveNumber, MM_PER_INCH, runoffRangeMm } from "@/lib/agri/runoff";
import type { EvidenceStatus } from "@/lib/evidence/status";
import type { FuturesBaseline } from "./types";

export interface FuturePlan {
  /** Share of curb-lane length turned into planted rain gardens with trees. */
  curbRainPct: number;
  /** Share of curb-lane length given to walking and sitting. */
  curbWalkPct: number;
  roofGreenPct: number;
  roofWhitePct: number;
  /** Share of large-office floor space given a deep retrofit. */
  retrofitPct: number;
  /** How many more stations are made step-free, in the recorded order. */
  stations: number;
  /** Share of the curb ramps that fail the screen which are rebuilt. */
  rampsPct: number;
  /** Top of a harbor gate line, feet NAVD88; 0 is no gate. */
  gateFt: number;
}

export const TODAY_PLAN: FuturePlan = { curbRainPct: 0, curbWalkPct: 0, roofGreenPct: 0, roofWhitePct: 0, retrofitPct: 0, stations: 0, rampsPct: 0, gateFt: 0 };

export const SHARE_STEP = 5;
export const GATE_MIN_FT = 8;
export const GATE_MAX_FT = 26;

const share = (value: unknown): number => {
  const n = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return Math.min(100, Math.max(0, Math.round(n / SHARE_STEP) * SHARE_STEP));
};

/** Any input, including a hand-edited link, becomes a plan the curb and roofs can hold. */
export function normalizePlan(input: Partial<Record<keyof FuturePlan, unknown>>, baseline: FuturesBaseline): FuturePlan {
  const curbRainPct = share(input.curbRainPct);
  const roofGreenPct = share(input.roofGreenPct);
  const stations = typeof input.stations === "number" && Number.isFinite(input.stations) ? Math.round(input.stations) : 0;
  const gate = typeof input.gateFt === "number" && Number.isFinite(input.gateFt) ? Math.round(input.gateFt) : 0;
  return {
    curbRainPct,
    curbWalkPct: Math.min(share(input.curbWalkPct), 100 - curbRainPct),
    roofGreenPct,
    roofWhitePct: Math.min(share(input.roofWhitePct), 100 - roofGreenPct),
    retrofitPct: share(input.retrofitPct),
    stations: Math.min(baseline.access.cornersWithin400.length - 1, Math.max(0, stations)),
    rampsPct: share(input.rampsPct),
    gateFt: gate < GATE_MIN_FT ? 0 : Math.min(GATE_MAX_FT, gate),
  };
}

export type FutureId = "sponge" | "gate" | "machines" | "door";

export interface FuturePreset {
  id: FutureId;
  name: string;
  /** What this future puts first, in one sentence. */
  idea: string;
  /** What it gives up or leaves alone. */
  gives: string;
  plan: (baseline: FuturesBaseline) => FuturePlan;
}

const allStations = (baseline: FuturesBaseline) => baseline.access.cornersWithin400.length - 1;

/** Deliberately one-sided, so the differences between them are easy to see. Not proposals by anyone. */
export const FUTURES: FuturePreset[] = [
  {
    id: "sponge",
    name: "Sponge",
    idea: "Streets and roofs hold rain and grow shade.",
    gives: "Most curb space goes to planting. The harbor can still come in.",
    plan: () => ({ ...TODAY_PLAN, curbRainPct: 60, curbWalkPct: 10, roofGreenPct: 50, retrofitPct: 10, rampsPct: 20 }),
  },
  {
    id: "gate",
    name: "Sea gate",
    idea: "A continuous gate line keeps the harbor out.",
    gives: "Streets, roofs and stations stay close to how they are now.",
    plan: () => ({ ...TODAY_PLAN, gateFt: 22, curbRainPct: 10, roofGreenPct: 5, retrofitPct: 10, rampsPct: 10 }),
  },
  {
    id: "machines",
    name: "Quiet machines",
    idea: "Offices are rebuilt from the inside to use less energy.",
    gives: "Little changes at street level.",
    plan: () => ({ ...TODAY_PLAN, retrofitPct: 80, roofWhitePct: 70, roofGreenPct: 10, curbRainPct: 5, rampsPct: 10 }),
  },
  {
    id: "door",
    name: "Open door",
    idea: "Every station, corner and sidewalk works without a step.",
    gives: "Curb space goes to people, so there is less for planting and loading.",
    plan: (baseline) => ({ ...TODAY_PLAN, stations: allStations(baseline), rampsPct: 100, curbWalkPct: 65, curbRainPct: 15, roofWhitePct: 10, retrofitPct: 10 }),
  },
];

/* ---------------------------------------------------------------- the test */

export type SeaId = "ordinary" | "sandy" | "sandy-2050s" | "sandy-2080s";
export type RainIn = 1 | 2.13 | 3.66;
export interface Stress {
  rainIn: RainIn;
  sea: SeaId;
}

/** Mean higher high water at the Battery, feet NAVD88 (NOAA station 8518750: 8.34 − 6.06). */
export const ORDINARY_HIGH_TIDE_FT = 2.28;
/** Highest recorded water at the Battery, 30 October 2012 GMT, feet NAVD88 (NOAA, verified). */
export const SANDY_PEAK_FT = 11.27;
/** NPCC4 Table 1, inches above 1995–2014, 10th and 90th percentile. */
export const SEA_RISE_IN: Record<"2050s" | "2080s", [number, number]> = { "2050s": [12, 23], "2080s": [21, 45] };

export const SEA_TESTS: Array<{ id: SeaId; label: string; detail: string }> = [
  { id: "ordinary", label: "An ordinary high tide", detail: "The average of each day’s higher high tide at the Battery." },
  { id: "sandy", label: "Sandy’s tide, today’s sea", detail: "The highest water the Battery gauge recorded in 2012." },
  { id: "sandy-2050s", label: "Sandy’s tide, 2050s sea", detail: "The same storm on a sea 12 to 23 inches higher." },
  { id: "sandy-2080s", label: "Sandy’s tide, 2080s sea", detail: "The same storm on a sea 21 to 45 inches higher." },
];
export const RAIN_TESTS: Array<{ inches: RainIn; label: string; detail: string }> = [
  { inches: 1, label: "1 inch", detail: "The storm the city sizes rain gardens for." },
  { inches: 2.13, label: "2.13 inches", detail: "The city’s moderate stormwater map, one hour." },
  { inches: 3.66, label: "3.66 inches", detail: "The city’s extreme stormwater map, one hour." },
];

/** Still-water level, feet NAVD88, low and high end. No waves. */
export function waterLevelFt(sea: SeaId): [number, number] {
  if (sea === "ordinary") return [ORDINARY_HIGH_TIDE_FT, ORDINARY_HIGH_TIDE_FT];
  if (sea === "sandy") return [SANDY_PEAK_FT, SANDY_PEAK_FT];
  const [low, high] = SEA_RISE_IN[sea === "sandy-2050s" ? "2050s" : "2080s"];
  return [SANDY_PEAK_FT + low / 12, SANDY_PEAK_FT + high / 12];
}

/* ------------------------------------------------------------ coefficients */

/** Width of a curb lane, m (8 ft). Assumed; the centreline file counts lanes but does not measure them. */
export const CURB_LANE_M = 2.44;
/** Curb length per new tree, m. Assumed. */
const TREE_SPACING_M: [number, number] = [8, 12];
/** Crown of a grown street tree, m² (5 to 9 m across). Assumed. */
const CROWN_M2: [number, number] = [20, 64];
/**
 * Water a rain garden can store, m of water per m² of garden: 2 ft of soil at
 * 25%, 2 ft of stone at 40% and 2 in of ponding at 75% (DEP standard design).
 */
export const GARDEN_STORE_M = 0.6096 * 0.25 + 0.6096 * 0.4 + 0.0508 * 0.75;
/** Share of that design storage seen in use: DEP site monitoring, 64% of target at the low end. */
const GARDEN_SMALL_STORM: [number, number] = [0.64, 1];
/** In DEP's third monitored area, storms over 1 inch showed no reduction at all. */
const GARDEN_LARGE_STORM: [number, number] = [0, 1];
/** Share of a storm a planted roof kept. Up to 1 inch: DEP pilot. 2 inches and over: Carson et al. 2013. */
const ROOF_SMALL_STORM: [number, number] = [0.3, 1];
const ROOF_LARGE_STORM: [number, number] = [0.21, 0.34];
/** Site energy saved by a deep office retrofit: the median of about 450 commercial projects (LBNL), and the mean of 18 chosen successes (ACEEE). */
export const RETROFIT_SAVING: [number, number] = [0.18, 0.37];

const KBTU_TO_GWH = 0.29307107 / 1_000_000;

/* ------------------------------------------------------------- indicators */

export type DomainId = "green" | "climate" | "access" | "energy" | "life";
export const DOMAINS: Record<DomainId, string> = {
  green: "Green infrastructure",
  climate: "Climate resilience",
  access: "Accessibility",
  energy: "Energy use",
  life: "Quality of life",
};

export type IndicatorId = "planted" | "canopy" | "rain-kept" | "below-water" | "cooler-roof" | "step-free" | "ramps" | "energy" | "walking" | "curb-left";

export interface Range {
  low: number;
  high: number;
}

export interface Indicator extends Range {
  id: IndicatorId;
  domain: DomainId;
  label: string;
  /** The same measure, short enough to sit beside the model. */
  short: string;
  unit: "%" | "buildings" | "GWh";
  /** End of the scale this is drawn on. */
  max: number;
  /** The same measure with nothing changed, under the same test. */
  today: Range;
  /** Which way most people would want it to go; null when that is a real question. */
  wanted: "more" | "less" | null;
  status: EvidenceStatus;
  /** The claim in the evidence ledger this rests on. */
  claimId: string;
  /** Why it is a range, or why it is not. */
  why: string;
  /** What the number becomes if the thing that lowers it does not work. */
  ifItFails?: Range;
}

/** Buildings whose recorded ground is below a water level. */
export function buildingsBelow(baseline: FuturesBaseline, levelFt: number): number {
  const { startFt, counts } = baseline.buildings.groundFt;
  return counts.reduce((sum, count, i) => sum + (startFt + i < levelFt ? count : 0), 0);
}

const ordered = (a: number, b: number): Range => ({ low: Math.min(a, b), high: Math.max(a, b) });
const clampRange = (range: Range, max: number): Range => ({ low: Math.min(max, Math.max(0, range.low)), high: Math.min(max, Math.max(0, range.high)) });

/** Runoff kept out of the sewers as a share of today's runoff, low and high. */
function rainKept(baseline: FuturesBaseline, plan: FuturePlan, rainIn: number): Range {
  const rainMm = rainIn * MM_PER_INCH;
  const small = rainIn <= 1;
  const land = baseline.place.landAreaM2;
  const roof = baseline.buildings.roofAreaM2;
  const park = baseline.green.parkM2;
  const paved = Math.max(0, land - roof - park);
  const hard = runoffRangeMm(rainMm, curveNumber("impervious", "D"));
  const lawn = runoffRangeMm(rainMm, curveNumber("open-space-good", "D"));
  const gardenM2 = (baseline.streets.curbLaneM * CURB_LANE_M * plan.curbRainPct) / 100;
  const roofM2 = (roof * plan.roofGreenPct) / 100;
  const [roofLow, roofHigh] = small ? ROOF_SMALL_STORM : ROOF_LARGE_STORM;
  const [gardenLow, gardenHigh] = small ? GARDEN_SMALL_STORM : GARDEN_LARGE_STORM;
  const ends = (["lambda020", "lambda005"] as const).map((lambda) => {
    const total = (hard[lambda] * (roof + paved) + lawn[lambda] * park) / 1000;
    // A planted roof keeps a share of the rain; an ordinary one already loses a little.
    const roofKept = (retained: number) => (Math.max(0, hard[lambda] - (1 - retained) * rainMm) * roofM2) / 1000;
    // Gardens catch street and sidewalk water only; roof drains go straight to the sewer.
    const street = (hard[lambda] * (baseline.streets.areaM2 + baseline.streets.sidewalkM2)) / 1000;
    const gardenLowM3 = Math.min(GARDEN_STORE_M * gardenLow * gardenM2, (street * plan.curbRainPct) / 100);
    const gardenHighM3 = Math.min(GARDEN_STORE_M * gardenHigh * gardenM2, street);
    return { low: (100 * (roofKept(roofLow) + gardenLowM3)) / total, high: (100 * (roofKept(roofHigh) + gardenHighM3)) / total };
  });
  return { low: Math.min(...ends.map((e) => e.low)), high: Math.max(...ends.map((e) => e.high)) };
}

interface Measured {
  value: Range;
  ifItFails?: Range;
}

function measure(baseline: FuturesBaseline, plan: FuturePlan, stress: Stress): Record<IndicatorId, Measured> {
  const land = baseline.place.landAreaM2;
  const roof = baseline.buildings.roofAreaM2;
  const { curbLaneM, sidewalkM2, areaM2: streetM2 } = baseline.streets;
  const gardenLength = (curbLaneM * plan.curbRainPct) / 100;
  const gardenM2 = gardenLength * CURB_LANE_M;
  const walkM2 = ((curbLaneM * plan.curbWalkPct) / 100) * CURB_LANE_M;
  const exact = (value: number): Measured => ({ value: { low: value, high: value } });

  const planted = (100 * (baseline.green.parkM2 + gardenM2 + (roof * plan.roofGreenPct) / 100)) / land;
  const canopy: Measured = {
    value: {
      low: baseline.green.canopyPct + (100 * (gardenLength / TREE_SPACING_M[1]) * CROWN_M2[0]) / land,
      high: baseline.green.canopyPct + (100 * (gardenLength / TREE_SPACING_M[0]) * CROWN_M2[1]) / land,
    },
  };

  const [waterLow, waterHigh] = waterLevelFt(stress.sea);
  const open = ordered(buildingsBelow(baseline, waterLow), buildingsBelow(baseline, waterHigh));
  const below: Measured =
    plan.gateFt === 0 || stress.sea === "ordinary" // storm gates stand open on an ordinary tide
      ? { value: open }
      : { value: { low: plan.gateFt >= waterLow ? 0 : open.low, high: plan.gateFt >= waterHigh ? 0 : open.high }, ifItFails: open };

  const { ramps, corners, cornersWithin400 } = baseline.access;
  const rampsPass = ramps.passesScreen + ((ramps.measured - ramps.passesScreen) * plan.rampsPct) / 100;

  const totalEnergy = baseline.energy.groups.reduce((sum, g) => sum + g.siteEnergyKbtu, 0);
  const office = baseline.energy.groups.find((g) => g.use === "office")?.siteEnergyKbtu ?? 0;
  const energy = (saving: number) => (totalEnergy - (office * plan.retrofitPct * saving) / 100) * KBTU_TO_GWH;

  return {
    planted: exact(planted),
    canopy,
    "rain-kept": { value: rainKept(baseline, plan, stress.rainIn) },
    "below-water": below,
    "cooler-roof": exact(plan.roofGreenPct + plan.roofWhitePct),
    "step-free": exact((100 * cornersWithin400[plan.stations]) / corners),
    ramps: exact((100 * rampsPass) / ramps.measured),
    energy: { value: ordered(energy(RETROFIT_SAVING[1]), energy(RETROFIT_SAVING[0])) },
    walking: exact((100 * (sidewalkM2 + walkM2)) / (sidewalkM2 + streetM2)),
    "curb-left": exact(100 - plan.curbRainPct - plan.curbWalkPct),
  };
}

type Meta = Pick<Indicator, "id" | "domain" | "label" | "short" | "unit" | "wanted" | "status" | "claimId" | "why"> & { max: (baseline: FuturesBaseline) => number };

export const INDICATORS: Meta[] = [
  {
    id: "planted", domain: "green", label: "Planted ground and roof", short: "Planted ground and roof", unit: "%", max: () => 100, wanted: "more", status: "modeled", claimId: "planted-space",
    why: "No range: it is arithmetic on mapped areas. Parks are counted whole, though parts of them are paved.",
  },
  {
    id: "canopy", domain: "green", label: "Land under trees", short: "Land under trees", unit: "%", max: () => 100, wanted: "more", status: "modeled", claimId: "canopy-cools",
    why: "The range is how far apart new trees stand and how wide they grow. It takes decades to reach either end.",
  },
  {
    id: "rain-kept", domain: "climate", label: "Runoff kept out of sewers", short: "Runoff kept out of sewers", unit: "%", max: () => 100, wanted: "more", status: "modeled", claimId: "rain-gardens-hold",
    why: "The range is what monitoring found: in storms over an inch, one of three monitored areas showed no reduction.",
  },
  {
    id: "below-water", domain: "climate", label: "Buildings standing below the water", short: "Buildings below the water", unit: "buildings", max: (b) => b.buildings.withGround, wanted: "less", status: "modeled", claimId: "ground-below-water",
    why: "The range is how much the sea rises. The rule compares two heights; it knows nothing of waves, basements or flow.",
  },
  {
    id: "cooler-roof", domain: "climate", label: "Roof turned planted or white", short: "Roof turned planted or white", unit: "%", max: () => 100, wanted: "more", status: "counterfactual", claimId: "white-roofs-cool",
    why: "No range: it is the share you set. How many roofs are already white is not in any record used here.",
  },
  {
    id: "step-free", domain: "access", label: "Corners near a step-free station", short: "Corners near a step-free station", unit: "%", max: () => 100, wanted: "more", status: "modeled", claimId: "step-free-reach",
    why: "No range: it is a count of corners within a 400 meter walk. Elevator outages are not counted.",
  },
  {
    id: "ramps", domain: "access", label: "Curb ramps passing a two-part screen", short: "Curb ramps passing the screen", unit: "%", max: () => 100, wanted: "more", status: "modeled", claimId: "ramp-screen",
    why: "No range: it is a count from a 2018–2019 survey. The city says the survey does not show ADA compliance.",
  },
  {
    id: "energy", domain: "energy", label: "Energy used by large buildings in a year", short: "Energy used by large buildings", unit: "GWh", max: (b) => b.energy.groups.reduce((s, g) => s + g.siteEnergyKbtu, 0) * KBTU_TO_GWH, wanted: "less", status: "modeled", claimId: "retrofits-save",
    why: "The range runs from the middle of about 450 ordinary projects to the average of 18 chosen because they worked.",
  },
  {
    id: "walking", domain: "life", label: "Street space for walking", short: "Street space for walking", unit: "%", max: () => 100, wanted: "more", status: "modeled", claimId: "walking-room",
    why: "No range: it is arithmetic on mapped areas. Scaffolding, stairs and stands are not subtracted.",
  },
  {
    id: "curb-left", domain: "life", label: "Curb left for loading, pickup and parking", short: "Curb left for loading", unit: "%", max: () => 100, wanted: null, status: "counterfactual", claimId: "curb-is-shared",
    why: "No range: it is what the other uses leave. Whether less is better depends on who you ask.",
  },
];

/** Every indicator for one future under one test, beside today under the same test. */
export function evaluate(baseline: FuturesBaseline, plan: FuturePlan, stress: Stress): Indicator[] {
  const now = measure(baseline, TODAY_PLAN, stress);
  const then = measure(baseline, plan, stress);
  return INDICATORS.map(({ max: maxOf, ...meta }) => {
    const max = maxOf(baseline);
    const failure = then[meta.id].ifItFails;
    return { ...meta, max, ...clampRange(then[meta.id].value, max), today: clampRange(now[meta.id].value, max), ...(failure ? { ifItFails: clampRange(failure, max) } : {}) };
  });
}
