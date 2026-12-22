/**
 * The field brief: two retrofit options for one lot, compared under one storm.
 * Everything a page shows and the brief prints comes from the object
 * `buildBrief` returns, so the two cannot disagree. A scenario with a missing
 * or invalid input returns its problems and no numbers.
 *
 * The Queens lot (`flushingSite`) and any lot a visitor outlines
 * (./siteBrief) are both a `BriefSite`, and share every line below.
 *
 * All runoff, storage and cost figures come from ./gi; nothing is assumed here
 * beyond which share of the lot each option takes.
 */

import type { FactorRange } from "./erosion";
import type { Fixture, ParkingData } from "./fixtures";
import { formatPercent, formatUsd } from "./format";
import { GI_PRACTICES, IMPERVIOUS_CN, NYC_FIRST_INCH_MM, retrofitCost, SQ_FT_PER_M2, stormCapture, type GiAllocation } from "./gi";
import { curveNumberRunoffMm, MM_PER_INCH, TR55_LOW_ACCURACY_RUNOFF_MM } from "./runoff";
import { quantileSorted } from "./spectral";

export const FLUSHING_PARKING_RECORD = {
  address: "135-23 39th Avenue, Queens, NY",
  total: 82,
  accessible: 4,
  fastCharging: 8,
  checked: "December 11, 2026",
  dotUrl: "https://www.nyc.gov/html/dot/html/motorist/parkinglist.shtml#:~:text=Flushing%20%232%20Municipal%20Parking%20Field",
  osmUrl: "https://www.openstreetmap.org/way/546943598",
} as const;

export type FieldOptionId = "edges" | "permeable";

/** The two reference options. `minPct`/`maxPct` bound the area a visitor can give each one. */
export const PARKING_FIELD_OPTIONS = [
  { id: "edges", label: "Rain garden", minPct: 1, maxPct: 15, allocation: { practice: "bioretention", footprintShare: 0.06, loadingRatio: 10 } },
  { id: "permeable", label: "Permeable paving", minPct: 5, maxPct: 50, allocation: { practice: "permeable", footprintShare: 0.3, loadingRatio: 1.5 } },
] satisfies Array<{ id: FieldOptionId; label: string; minPct: number; maxPct: number; allocation: GiAllocation }>;

export type StormId = "typical" | "inch" | "heavy" | "max";

export interface ParkingStorm {
  label: string;
  /** Rain depth, mm. NaN when the gauge record cannot supply it. */
  mm: number;
  detail: string;
  /** "plan": a published design depth. "gauge": read from the site's rain record. */
  basis: "plan" | "gauge";
}

/** The four storms offered for a lot. Missing gauge days are left out, never counted as dry. */
export function parkingStorms(
  dailyMm: ReadonlyArray<number | null>,
  { gauge = "Central Park", planNote = "" }: { gauge?: string; planNote?: string } = {}
): Record<StormId, ParkingStorm> {
  const wet = dailyMm.filter((v): v is number => Number.isFinite(v) && v! >= 1).sort((a, b) => a - b);
  const at = (q: number) => (wet.length ? quantileSorted(wet, q) : Number.NaN);
  return {
    typical: { label: "A typical rain day", mm: at(0.5), detail: "median of days with at least 0.04 in (1 mm), 2015–2024", basis: "gauge" },
    inch: { label: "The first inch", mm: NYC_FIRST_INCH_MM, detail: `the depth New York’s 2010 Green Infrastructure Plan aims to manage${planNote}`, basis: "plan" },
    heavy: { label: "A heavy day", mm: at(0.95), detail: "95th percentile of rain days, 2015–2024", basis: "gauge" },
    max: { label: "The wettest day", mm: wet.length ? wet[wet.length - 1] : Number.NaN, detail: `largest daily total at ${gauge}, 2015–2024`, basis: "gauge" },
  };
}

type Shares = Record<FieldOptionId, number>;

const REFERENCE_SHARES: Shares = {
  edges: PARKING_FIELD_OPTIONS[0].allocation.footprintShare,
  permeable: PARKING_FIELD_OPTIONS[1].allocation.footprintShare,
};

/** Both options against the same untouched lot under the same rain. Volumes are runoff leaving the lot, m³. */
export function parkingFieldComparison(areaM2: number, rainfallMm: number, shares: Shares = REFERENCE_SHARES) {
  const baseline = stormCapture(areaM2, rainfallMm, []).baselineRunoffM3;
  const options = PARKING_FIELD_OPTIONS.map(({ id, label, allocation: reference }) => {
    const allocation: GiAllocation = { ...reference, footprintShare: shares[id] };
    const run = (storage: keyof FactorRange) => stormCapture(areaM2, rainfallMm, [allocation], storage);
    const central = run("central");
    return {
      id,
      label,
      allocation,
      footprintM2: central.perPractice[0].footprintM2,
      /** Share of the lot the model routes through the practice, its own footprint included. */
      treatedShare: 1 - central.untreatedM2 / areaM2,
      central: central.retrofitRunoffM3,
      lower: run("high").retrofitRunoffM3,
      upper: run("low").retrofitRunoffM3,
      cost: retrofitCost(areaM2, [allocation]).total,
    };
  });
  const [a, b] = options;
  return { baseline, options, rangesOverlap: a.lower <= b.upper && b.lower <= a.upper };
}

export type FieldOption = ReturnType<typeof parkingFieldComparison>["options"][number];

/* ------------------------------------------------------------- scenario */

/** What a visitor sets. `NaN` or an unknown storm means "present but unreadable" and withholds the brief. */
export interface FieldScenario {
  stormId: string;
  edgesPct: number;
  permeablePct: number;
}

export const REFERENCE_SCENARIO: FieldScenario = {
  stormId: "inch",
  edgesPct: Math.round(REFERENCE_SHARES.edges * 100),
  permeablePct: Math.round(REFERENCE_SHARES.permeable * 100),
};

/** Reads a shared link. A parameter that is absent takes the reference value; one that is unreadable is not guessed at. */
export function readScenario(params: URLSearchParams): FieldScenario {
  const pct = (key: string, reference: number) => {
    const raw = params.get(key);
    if (raw === null) return reference;
    return /^\d{1,3}$/.test(raw) ? Number(raw) : Number.NaN;
  };
  return {
    stormId: params.get("storm") ?? REFERENCE_SCENARIO.stormId,
    edgesPct: pct("garden", REFERENCE_SCENARIO.edgesPct),
    permeablePct: pct("paving", REFERENCE_SCENARIO.permeablePct),
  };
}

export function scenarioQuery(s: FieldScenario): string {
  return new URLSearchParams({ storm: s.stormId, garden: String(s.edgesPct), paving: String(s.permeablePct) }).toString();
}

/* ----------------------------------------------------------------- site */

/** A sentence for the sheet: plain text with links, so data can carry its own sources. */
export type Statement = Array<string | { text: string; href?: string; strong?: boolean }>;

/** One lot and its rain record: everything a brief needs besides the scenario. */
export interface BriefSite {
  name: string;
  /** Where to find it, as printed under "Site". */
  location: string;
  areaM2: number;
  ring: Array<[number, number]>;
  /** Completes "28,546 ft² (2,652 m²) …". */
  outlineBasis: string;
  credit: string;
  /** Every parking count on record. Empty when nobody has supplied one. */
  counts: number[];
  /** What is on record about the site, for "Observed or published". */
  records: Statement[];
  /** Null when no usable record was found. */
  rain: { gauge: string; dailyMm: ReadonlyArray<number | null>; statement: Statement } | null;
  planNote?: string;
  retrievedAt: string;
  contentHash: string;
  /** Where the brief lives, and the parameters that identify the site there. */
  path: string;
  params: Record<string, string>;
}

const longDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

export const gaugeDataUrl = (station: string): string =>
  `https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries&stations=${station}&startDate=2015-01-01&endDate=2024-12-31&dataTypes=PRCP&format=json&units=metric`;

/** The Queens demonstration lot, from its frozen fixture. */
export function flushingSite(fixture: Fixture<ParkingData>): BriefSite {
  const site = fixture.data?.site;
  const record = FLUSHING_PARKING_RECORD;
  const capacity = Number(site?.osmTags?.capacity ?? Number.NaN);
  const mapped = Number.isInteger(capacity) && capacity > 0 ? capacity : null;
  const retrievedAt = fixture.provenance?.retrievedAt ?? "";
  const retrieved = longDay(retrievedAt);
  const osm = { text: "OpenStreetMap", href: record.osmUrl };
  return {
    name: site?.name ?? "",
    location: record.address,
    areaM2: site?.areaM2 as number,
    ring: site?.ring ?? [],
    outlineBasis: "inside the OpenStreetMap outline",
    credit: "Outline © OpenStreetMap contributors.",
    counts: mapped === null ? [record.total] : [record.total, mapped],
    records: [
      [
        { text: mapped === null ? "One parking count." : mapped === record.total ? "Parking counts match." : "Parking counts disagree.", strong: true },
        " ",
        { text: "NYC DOT", href: record.dotUrl },
        ` lists ${record.total} spaces, with ${record.accessible} accessible and ${record.fastCharging} fast-charging (checked ${record.checked}). `,
        osm,
        mapped === null ? ` has no usable count to compare; its outline was retrieved ${retrieved}.` : `, which supplies the outline, lists ${mapped} (retrieved ${retrieved}).`,
      ],
    ],
    rain: {
      gauge: "Central Park",
      dailyMm: fixture.data?.rain?.dailyMm ?? [],
      statement: ["Rain: ", { text: "NOAA gauge USW00094728", href: gaugeDataUrl("USW00094728") }, `, Central Park, about 7 mi (11 km) away, retrieved ${retrieved}.`],
    },
    retrievedAt,
    contentHash: fixture.provenance?.contentHash ?? "",
    path: "/demos/parking-lot/brief",
    params: {},
  };
}

export const siteStorms = (site: BriefSite) => parkingStorms(site.rain?.dailyMm ?? [], { gauge: site.rain?.gauge, planNote: site.planNote });

/** The query that reopens this site and scenario. */
export const briefQuery = (site: Pick<BriefSite, "params">, scenario: FieldScenario): string =>
  [new URLSearchParams(site.params).toString(), scenarioQuery(scenario)].filter(Boolean).join("&");

/* ---------------------------------------------------------------- brief */

export interface FieldBrief {
  site: BriefSite;
  storm: ParkingStorm;
  scenario: FieldScenario;
  baseline: number;
  options: FieldOption[];
  rangesOverlap: boolean;
  retrievedOn: string;
  /** Limits that apply to this scenario in particular. */
  cautions: string[];
}

export type FieldBriefResult = { ok: true; brief: FieldBrief } | { ok: false; problems: string[] };

const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

export const buildFieldBrief = (fixture: Fixture<ParkingData>, scenario: FieldScenario): FieldBriefResult => buildBrief(flushingSite(fixture), scenario);

export function buildBrief(site: BriefSite, scenario: FieldScenario): FieldBriefResult {
  const storms = siteStorms(site);
  const storm = Object.keys(storms).includes(scenario.stormId) ? storms[scenario.stormId as StormId] : undefined;
  const problems: string[] = [];

  if (!storm) problems.push("The storm is not one of the four offered.");
  else if (!positive(storm.mm)) problems.push(`There is no usable rain depth for “${storm.label.toLowerCase()}”.`);
  if (!positive(site.areaM2)) problems.push("The lot area is missing from the site data.");
  if (site.ring.length < 4) problems.push("The lot outline is missing from the site data.");
  if (!site.contentHash || !Number.isFinite(Date.parse(site.retrievedAt))) problems.push("The site data has no source date or content hash.");
  const pcts: Record<FieldOptionId, number> = { edges: scenario.edgesPct, permeable: scenario.permeablePct };
  for (const o of PARKING_FIELD_OPTIONS) {
    const pct = pcts[o.id];
    if (!Number.isInteger(pct) || pct < o.minPct || pct > o.maxPct) problems.push(`${o.label} needs a whole share of the lot from ${o.minPct}% to ${o.maxPct}%.`);
  }
  if (problems.length || !storm) return { ok: false, problems };

  const { baseline, options, rangesOverlap } = parkingFieldComparison(site.areaM2, storm.mm, { edges: pcts.edges / 100, permeable: pcts.permeable / 100 });
  if (!positive(baseline)) return { ok: false, problems: ["This rain depth produces no modeled runoff, so there is nothing to compare."] };
  if (options.some((o) => ![o.central, o.lower, o.upper, o.treatedShare, ...Object.values(o.cost)].every(Number.isFinite)))
    return { ok: false, problems: ["The model did not return a usable number for this scenario."] };

  const cautions: string[] = [];
  const runoffMm = curveNumberRunoffMm(storm.mm, IMPERVIOUS_CN);
  if (runoffMm < TR55_LOW_ACCURACY_RUNOFF_MM)
    cautions.push(`This storm gives ${inches(runoffMm)} in of runoff. The TR-55 method is less accurate below ${inches(TR55_LOW_ACCURACY_RUNOFF_MM)} in.`);
  const whole = options.filter((o) => o.treatedShare > 0.9995);
  if (whole.length)
    cautions.push(`The model drains the whole lot to the ${whole.map((o) => o.label.toLowerCase()).join(" and to the ")}. Real grades and inlets would let some runoff bypass it.`);

  return { ok: true, brief: { site, storm, scenario, baseline, options, rangesOverlap, retrievedOn: new Date(site.retrievedAt).toISOString().slice(0, 10), cautions } };
}

/* -------------------------------------------------------------- display */

const FT3_PER_M3 = 35.3147;
const grouped = (digits: number) => new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const inches = (mm: number) => grouped(2).format(mm / MM_PER_INCH);

function inSteps(value: number, step: number): string {
  if (value > 0 && value < step / 2) return `under ${step}`;
  return grouped(step < 1 ? 1 : 0).format(Math.round(Math.abs(value) / step) * step);
}

/**
 * Volumes, in cubic feet with cubic metres beside them. Each unit has one
 * rounding step per brief, set by the untreated lot, so that "640" and "1,240"
 * add up to "1,880" within one step.
 */
export const formatVolume = (brief: Pick<FieldBrief, "baseline">, m3: number): string => inSteps(m3 * FT3_PER_M3, brief.baseline < 10 ? 1 : 10);
export const formatCubicMetres = (brief: Pick<FieldBrief, "baseline">, m3: number): string => inSteps(m3, brief.baseline < 10 ? 0.1 : 1);

/** The demonstrations' percent rounding, set the way a U.S. reader expects it: "66%". */
export const percent = (share: number): string => formatPercent(share).replace(" %", "%");

export const formatStormDepth = (mm: number): string => `${inches(mm)} in (${grouped(1).format(mm)} mm)`;

const squareFeet = (m2: number): string => grouped(0).format(Number((m2 * SQ_FT_PER_M2).toPrecision(3)));
/** Areas to three significant figures: the outline is no better than that. */
export const formatArea = (m2: number): string => `${squareFeet(m2)} ft²`;
export const formatSquareMetres = (m2: number): string => `${grouped(0).format(Number(m2.toPrecision(3)))} m²`;

/** Runoff kept out relative to the untouched lot, with the spread from the storage assumption. */
export function keptOut(brief: Pick<FieldBrief, "baseline">, o: Pick<FieldOption, "central" | "lower" | "upper">) {
  const low = brief.baseline - o.upper;
  const central = brief.baseline - o.central;
  const high = brief.baseline - o.lower;
  const [lo, hi] = [formatVolume(brief, low), formatVolume(brief, high)];
  return { low, central, high, share: central / brief.baseline, span: lo === hi ? null : `${lo}–${hi}` };
}

/** Spaces a footprint equals by area, under each count on record. No count is preferred, and none is invented. */
export function spacesByArea(brief: Pick<FieldBrief, "site">, share: number): string | null {
  const each = [...new Set(brief.site.counts.map((c) => Math.max(1, Math.round(c * share))))].sort((a, b) => a - b);
  if (!each.length) return null;
  return `${each.map((n) => n.toLocaleString("en-US")).join("–")} ${each[each.length - 1] === 1 ? "space" : "spaces"}`;
}

/** The tradeoff in plain sentences, written from the same numbers as the table. */
export function describeTradeoff(brief: FieldBrief): string[] {
  const [garden, paving] = brief.options;
  const [g, p] = [keptOut(brief, garden), keptOut(brief, paving)];
  const [gv, pv] = [formatVolume(brief, g.central), formatVolume(brief, p.central)];
  const runoff =
    gv === pv
      ? `Both options keep out about ${gv} ft³ in this storm.`
      : g.central > p.central
        ? `The rain garden keeps out more runoff in this storm (${gv} against ${pv} ft³).`
        : `Permeable paving keeps out more runoff in this storm (${pv} against ${gv} ft³).`;
  const separated =
    gv === pv
      ? ""
      : brief.rangesOverlap
        ? " Their storage ranges overlap, so runoff alone does not separate them."
        : " The gap holds across the storage range, under these assumptions only.";
  const [cg, cp] = [garden.cost, paving.cost];
  const spaces = spacesByArea(brief, garden.allocation.footprintShare);
  const costsOverlap = cg.low <= cp.high && cp.low <= cg.high;
  return [
    runoff + separated,
    `Paving rebuilds ${percent(paving.allocation.footprintShare)} of the lot at about ${formatUsd(cp.central)}; the rain garden takes ${percent(garden.allocation.footprintShare)} at about ${formatUsd(cg.central)}.${costsOverlap ? " The cost ranges overlap." : ""}`,
    `${spaces ? `The rain garden gives up the area of about ${spaces.replace(" ", " parking ")}.` : `The rain garden gives up ${formatArea(garden.footprintM2)} of pavement; no parking count was supplied.`} Paving is assumed to stay parkable.`,
  ];
}

/** What one option does in this storm, for the line under its slider. */
export function readout(result: FieldBriefResult, id: FieldOptionId): string | undefined {
  if (!result.ok) return undefined;
  const { brief } = result;
  const option = brief.options.find((o) => o.id === id)!;
  return `Keeps out ${formatVolume(brief, keptOut(brief, option).central)} of ${formatVolume(brief, brief.baseline)} ft³, for about ${formatUsd(option.cost.central)}.`;
}

/** Unit cost assumed for a practice, back in the published $/ft². */
export function unitCostPerSqFt(option: FieldOption): string {
  const c = GI_PRACTICES[option.allocation.practice].costPerM2;
  const [low, central, high] = [c.low, c.central, c.high].map((v) => v / SQ_FT_PER_M2);
  const f = (v: number) => (Math.abs(v - Math.round(v)) < 1e-6 ? String(Math.round(v)) : v.toFixed(2));
  return `$${f(central)}/ft² ($${f(low)}–${f(high)})`;
}
