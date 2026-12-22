/**
 * The standing record of one lot, from first screen to signed-off scenario.
 *
 * A record is a snapshot of the lot plus an append-only log. Everything else
 * (what the visit found, which scenario stands, who signed) is worked out by
 * replaying the log, so nothing can change without leaving an entry. Each entry
 * carries the hash of the one before it, and reading a record checks the chain.
 *
 * The chain shows that a record was edited outside the app. It does not prove
 * who wrote it: names are typed, not verified, and somebody who rewrites the
 * whole file can rehash it. A sign-off here is not a professional seal.
 *
 * Nothing in this file estimates runoff or cost. Those come from
 * ./parkingFieldBrief, for the same inputs, every time.
 */

import { canonicalJson } from "@/lib/counterfactual/hashing";
import { sha256 } from "@/lib/sha256";
import { compass, slopePercent } from "./groundRecords";
import { outlineAreaM2, type LngLat } from "./siteBrief";
import { buildBrief, keptOut, scenarioQuery, type BriefSite, type FieldBrief, type FieldOptionId, type FieldScenario } from "./parkingFieldBrief";

/* -------------------------------------------------------------- checks */

export type CheckId = "stalls" | "drains" | "routes" | "slope" | "chargers" | "soil";
export type Conditions = "dry" | "rain" | "snow";

export interface Check {
  id: CheckId;
  label: string;
  task: string;
  /** Checks that have to be settled first, and why. */
  after: CheckId[];
  because?: string;
  /** Why snow on the ground rules it out. Absent when it does not. */
  snow?: string;
  /** What rain lets you see. Checks with this come first on a wet day. */
  rain?: string;
}

/** The visit, in the order of the brief's own checklist. */
export const CHECKS: Check[] = [
  { id: "stalls", label: "Stalls", task: "Count total, accessible and charging spaces.", after: [], snow: "Snow hides the striping." },
  { id: "drains", label: "Drains", task: "Locate inlets and verify where they discharge.", after: [], snow: "Snow hides the inlets.", rain: "Rain shows which inlets take water." },
  { id: "routes", label: "Accessible routes", task: "Trace stalls, aisles and paths to exits.", after: [], snow: "Snow hides markings and ramps." },
  { id: "slope", label: "Slope", task: "Trace where water flows, and any low spots.", after: [], snow: "Snow hides low spots.", rain: "Rain shows where water runs and ponds." },
  { id: "chargers", label: "Chargers", task: "Locate equipment and service access.", after: [] },
  { id: "soil", label: "Soil", task: "Flag feasible places for infiltration tests.", after: ["drains", "slope"], because: "A test spot has to be somewhere water can reach.", snow: "Snow hides the ground." },
];

export const checkById = (id: string): Check => {
  const found = CHECKS.find((c) => c.id === id);
  if (!found) throw new RangeError(`There is no check called “${id}”.`);
  return found;
};

/* ----------------------------------------------------------------- log */

export type Finding = "ok" | "issue" | "na" | "open";
export type Role = "preparer" | "reviewer";

export type SiteEvent =
  | { kind: "saved"; by: string; site: string; scenario: FieldScenario }
  | { kind: "checked"; by: string; check: CheckId; finding: Finding; note: string; count?: number }
  | { kind: "proposed"; by: string; change: string; scenario: FieldScenario; reason: string }
  | { kind: "signed"; by: string; change: string; role: Role; alone?: boolean }
  | { kind: "withdrawn"; by: string; change: string };

export interface LogEntry {
  seq: number;
  at: string;
  event: SiteEvent;
  prev: string;
  hash: string;
}

export interface SiteRecord {
  id: string;
  site: BriefSite;
  log: LogEntry[];
}

const seal = ({ seq, at, event, prev }: Omit<LogEntry, "hash">): string => sha256(canonicalJson({ seq, at, event, prev }));
const siteHash = (site: BriefSite): string => sha256(canonicalJson(plain(site)));
/** Drops undefined fields, so what is hashed is what a file can hold. */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/* -------------------------------------------------------------- replay */

export interface CheckState {
  finding: Finding;
  note: string;
  count?: number;
  by?: string;
  at?: string;
}

export interface Change {
  id: string;
  from: FieldScenario;
  to: FieldScenario;
  reason: string;
  by: string;
  at: string;
  signed: Partial<Record<Role, { by: string; at: string }>>;
  /** True when one person signed both roles and said so. */
  alone: boolean;
  status: "open" | "applied" | "withdrawn";
}

export interface SiteState {
  scenario: FieldScenario;
  checks: Record<CheckId, CheckState>;
  changes: Change[];
}

export const NAME_MAX = 60;
export const NOTE_MAX = 400;
const samePerson = (a: string, b: string): boolean => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();
const sameScenario = (a: FieldScenario, b: FieldScenario): boolean => scenarioQuery(a) === scenarioQuery(b);
const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;

/** What is wrong with an event in this state, or null. The same rules admit an event and re-check it on reading. */
function refusal(state: SiteState | null, site: BriefSite, event: SiteEvent): string | null {
  if (!text(event.by, NAME_MAX) || !event.by.trim()) return "Say who is recording this.";
  if (event.kind === "saved") {
    if (state) return "This lot is already saved.";
    if (event.site !== siteHash(site)) return "The lot does not match the one that was saved.";
    return buildBrief(site, event.scenario).ok ? null : "This scenario has no brief, so there is nothing to save.";
  }
  if (!state) return "The record does not start with the lot being saved.";
  if (!["checked", "proposed", "signed", "withdrawn"].includes(event.kind)) return "That is not something this record keeps.";
  if (event.kind === "checked") {
    if (!CHECKS.some((c) => c.id === event.check)) return "That is not one of the site checks.";
    if (!["ok", "issue", "na", "open"].includes(event.finding)) return "That is not a finding.";
    if (!text(event.note, NOTE_MAX)) return `Keep the note under ${NOTE_MAX} characters.`;
    if (event.finding === "issue" && !event.note.trim()) return "Say what the problem is.";
    if (event.count !== undefined && (event.check !== "stalls" || !Number.isInteger(event.count) || event.count < 0 || event.count > 9999)) return "The count needs a whole number from 0 to 9999.";
    return null;
  }
  const change = state.changes.find((c) => c.id === event.change);
  if (event.kind === "proposed") {
    if (change) return "That change is already on record.";
    if (state.changes.some((c) => c.status === "open")) return "Settle the open change first.";
    if (!text(event.reason, NOTE_MAX) || !event.reason.trim()) return "Say why the scenario should change.";
    if (sameScenario(event.scenario, state.scenario)) return "That is the scenario already on record.";
    return buildBrief(site, event.scenario).ok ? null : "That scenario has no brief, so it can’t replace this one.";
  }
  if (!change) return "That change is not on record.";
  if (change.status !== "open") return `That change was already ${change.status}.`;
  if (event.kind === "withdrawn") return null;
  if (event.role !== "preparer" && event.role !== "reviewer") return "That is not a sign-off role.";
  if (change.signed[event.role]) return `The ${event.role} has already signed.`;
  const other = change.signed[event.role === "preparer" ? "reviewer" : "preparer"];
  if (other && samePerson(other.by, event.by) && !event.alone) return "The reviewer has to be somebody else, unless you work alone.";
  return null;
}

function next(state: SiteState | null, { event, at }: Pick<LogEntry, "event" | "at">): SiteState {
  if (event.kind === "saved")
    return { scenario: event.scenario, checks: Object.fromEntries(CHECKS.map((c) => [c.id, { finding: "open", note: "" }])) as SiteState["checks"], changes: [] };
  const s = state!;
  if (event.kind === "checked") {
    const { finding, note, count, by } = event;
    return { ...s, checks: { ...s.checks, [event.check]: { finding, note, by, at, ...(count !== undefined && { count }) } } };
  }
  if (event.kind === "proposed")
    return { ...s, changes: [...s.changes, { id: event.change, from: s.scenario, to: event.scenario, reason: event.reason, by: event.by, at, signed: {}, alone: false, status: "open" }] };
  let scenario = s.scenario;
  const changes = s.changes.map((c): Change => {
    if (c.id !== event.change) return c;
    if (event.kind === "withdrawn") return { ...c, status: "withdrawn" };
    const signed = { ...c.signed, [event.role]: { by: event.by, at } };
    if (!signed.preparer || !signed.reviewer) return { ...c, signed };
    // The second signature is what changes the scenario. Nothing else can.
    scenario = c.to;
    return { ...c, signed, alone: samePerson(signed.preparer.by, signed.reviewer.by), status: "applied" };
  });
  return { ...s, scenario, changes };
}

export type ReadResult = { ok: true; state: SiteState } | { ok: false; entry: number; problem: string };

/** Replays a record, checking every seal and every rule on the way. */
export function readRecord({ site, log }: SiteRecord): ReadResult {
  let state: SiteState | null = null;
  let prev = "";
  for (const [i, entry] of log.entries()) {
    const stop = (problem: string): ReadResult => ({ ok: false, entry: i + 1, problem });
    if (entry.seq !== i + 1 || entry.prev !== prev) return stop("An entry is missing or out of order.");
    if (seal(entry) !== entry.hash) return stop("An entry was changed after it was written.");
    if (!Number.isFinite(Date.parse(entry.at))) return stop("An entry has no readable date.");
    const problem = refusal(state, site, entry.event);
    if (problem) return stop(problem);
    state = next(state, entry);
    prev = entry.hash;
  }
  return state ? { ok: true, state } : { ok: false, entry: 0, problem: "The record is empty." };
}

export type AppendResult = { ok: true; record: SiteRecord } | { ok: false; problem: string };

/** Adds one entry, or says why not. The record passed in is never altered. */
export function append(record: SiteRecord, event: SiteEvent, now: Date): AppendResult {
  const read = record.log.length ? readRecord(record) : null;
  if (read && !read.ok) return { ok: false, problem: `This record was changed outside the app at entry ${read.entry}, so nothing can be added to it.` };
  const clean = plain(event);
  const problem = refusal(read ? read.state : null, record.site, clean);
  if (problem) return { ok: false, problem };
  const last = record.log[record.log.length - 1];
  const entry = { seq: record.log.length + 1, at: now.toISOString(), event: clean, prev: last?.hash ?? "" };
  return { ok: true, record: { ...record, log: [...record.log, { ...entry, hash: seal(entry) }] } };
}

/** Saves a lot with the scenario on screen as its first agreed scenario. */
export function saveSite(site: BriefSite, scenario: FieldScenario, by: string, now: Date): AppendResult {
  const kept = plain(site);
  return append({ id: siteId(site), site: kept, log: [] }, { kind: "saved", by, site: siteHash(kept), scenario }, now);
}

/** One record per outline: the same lot opened twice is the same site. */
export const siteId = (site: Pick<BriefSite, "ring">): string => sha256(canonicalJson(site.ring)).slice(0, 16);

/* ----------------------------------------------------------- readiness */

const settled = (s: CheckState): boolean => s.finding === "ok" || s.finding === "na";

export interface Readiness {
  state: "ready" | "blocked" | "done";
  blockers: string[];
}

/** Whether a check can be done now. Reading it changes nothing and logs nothing. */
export function readiness(state: SiteState, id: CheckId, conditions: Conditions | null): Readiness {
  const check = checkById(id);
  if (settled(state.checks[id])) return { state: "done", blockers: [] };
  const waiting = check.after.filter((a) => !settled(state.checks[a]));
  const blockers = [
    ...(waiting.length ? [`Settle ${waiting.map((a) => checkById(a).label.toLowerCase()).join(" and ")} first. ${check.because}`] : []),
    ...(conditions === "snow" && check.snow ? [check.snow] : []),
  ];
  return { state: blockers.length ? "blocked" : "ready", blockers };
}

export type SiteStatus = "to-visit" | "started" | "held" | "screened";
export const STATUS_LABEL: Record<SiteStatus, string> = { "to-visit": "To visit", started: "Visit started", held: "Problem found", screened: "Checks done" };

export function siteStatus(state: SiteState): SiteStatus {
  const all = CHECKS.map((c) => state.checks[c.id]);
  if (all.some((s) => s.finding === "issue")) return "held";
  if (all.every(settled)) return "screened";
  return all.some((s) => s.finding !== "open") ? "started" : "to-visit";
}

export interface NextStep {
  record: SiteRecord;
  check: Check;
  why: string | null;
}

/**
 * What can be done now across every lot, so a trip is not wasted when one lot
 * is stuck. Uses the conditions given, never assumed ones. Lots with a visit
 * under way come first, then checks the weather favours, then checks others wait for.
 */
export function nextSteps(sites: Array<{ record: SiteRecord; state: SiteState }>, conditions: Conditions | null): NextStep[] {
  const unlocks = (id: CheckId) => CHECKS.filter((c) => c.after.includes(id)).length;
  return sites
    .flatMap(({ record, state }, order) =>
      CHECKS.filter((c) => readiness(state, c.id, conditions).state === "ready" && state.checks[c.id].finding === "open").map((check) => ({
        record,
        check,
        why: conditions === "rain" && check.rain ? check.rain : null,
        rank: [siteStatus(state) === "to-visit" ? 1 : 0, conditions === "rain" && check.rain ? 0 : 1, -unlocks(check.id), order, CHECKS.indexOf(check)],
      }))
    )
    .sort((a, b) => a.rank.map((v, i) => v - b.rank[i]).find((d) => d !== 0) ?? 0)
    .map(({ record, check, why }) => ({ record, check, why }));
}

/* ---------------------------------------------------------- comparison */

export interface SiteFigures {
  brief: FieldBrief;
  keptM3: number;
  share: number;
  costUsd: number;
  /** Central cost over central runoff kept out, USD per m³ of this one storm. */
  usdPerM3: number;
}

/** One option at one lot, at its agreed share and prices, under a storm shared by every lot in the comparison. */
export function figures(site: BriefSite, scenario: FieldScenario, option: FieldOptionId, storm: Pick<FieldScenario, "stormId" | "ownIn">): SiteFigures | null {
  const result = buildBrief(site, { ...scenario, ownBasis: undefined, ownIn: undefined, ...storm });
  if (!result.ok) return null;
  const { brief } = result;
  const o = brief.options.find((x) => x.id === option)!;
  const kept = keptOut(brief, o);
  return kept.central > 0 ? { brief, keptM3: kept.central, share: kept.share, costUsd: o.cost.central, usdPerM3: o.cost.central / kept.central } : null;
}

/* --------------------------------------------------------------- flags */

export interface Flag {
  /** "site": found on the visit. "record": in the published records or missing from them. */
  from: "site" | "record";
  text: string;
}

const feet = (cm: number): string => `${(Math.round((cm / 30.48) * 2) / 2).toLocaleString("en-US")} ft`;

/** What could stop this lot, or is not known. Taken from the records and the visit; no score is made of them. */
export function flags({ site }: SiteRecord, state: SiteState): Flag[] {
  const found: Flag[] = [];
  for (const c of CHECKS) if (state.checks[c.id].finding === "issue") found.push({ from: "site", text: `${c.label}: ${state.checks[c.id].note}` });
  const counted = state.checks.stalls.count;
  const counts = [...new Set(site.counts)];
  const record = (line: string) => found.push({ from: "record", text: line });
  if (counted !== undefined) {
    if (counts.some((n) => n !== counted)) found.push({ from: "site", text: `Counted ${counted} spaces. Records say ${counts.join(" and ")}.` });
  } else if (counts.length > 1) record(`Parking counts disagree: ${counts.join(" and ")}.`);
  else if (!counts.length) record("No parking count.");

  const soil = site.soil;
  if (soil && !settled(state.checks.soil)) {
    const [top] = soil;
    if (!top.group) record("The soil map gives no drainage group here.");
    else if (/[CD]/.test(top.group)) record(`Mapped soil is hydrologic group ${top.group}, which takes in water slowly.`);
    if (top.waterTableCm !== null) record(`Seasonal water table on record as shallow as ${feet(top.waterTableCm)}.`);
    if (top.bedrockCm !== null) record(`Bedrock on record as shallow as ${feet(top.bedrockCm)}.`);
  } else if (!soil && !settled(state.checks.soil)) record("No soil record.");
  if (!settled(state.checks.slope)) {
    if (!site.grade) record("No lidar slope.");
    else if (site.grade.bearing === null) record("No single direction of fall. Look for inlets inside the lot.");
  }
  if (!site.rain) record("No nearby rain record, so only the first inch or your own storm.");
  return found;
}

/* ------------------------------------------------------------ evidence */

export type Standing = "checked" | "published" | "entered" | "conflict" | "missing";
export const STANDING_LABEL: Record<Standing, string> = { checked: "Checked on site", published: "Published, unchecked", entered: "Entered, unchecked", conflict: "Conflict", missing: "Missing" };

export interface Evidence {
  id: "outline" | "rain" | "count" | "slope" | "soil" | "drains";
  label: string;
  text: string;
  standing: Standing;
}

/** What stands behind a lot's numbers, and how far each piece has been checked. */
export function evidence({ site }: SiteRecord, state: SiteState): Evidence[] {
  const own = site.path === "/brief";
  type Found = Pick<Evidence, "text" | "standing">;
  const visited = (id: "slope" | "soil" | "drains", label: string, onRecord: Found): Evidence => {
    const c = state.checks[id];
    if (c.finding === "issue") return { id, label, text: c.note, standing: "conflict" };
    if (c.finding === "ok") return { id, label, text: c.note || `Checked by ${c.by}.`, standing: "checked" };
    if (c.finding === "na") return { id, label, text: c.note || "Marked as not applying here.", standing: "checked" };
    return { id, label, ...onRecord };
  };
  const spaces = (): Found => {
    const counts = [...new Set(site.counts)];
    const { count } = state.checks.stalls;
    if (count !== undefined) return { text: `${count} counted on site.${counts.some((n) => n !== count) ? ` Records say ${counts.join(" and ")}.` : ""}`, standing: "checked" };
    if (counts.length > 1) return { text: `Records say ${counts.join(" and ")}.`, standing: "conflict" };
    return counts.length ? { text: `${counts[0]}, from one source.`, standing: own ? "entered" : "published" } : { text: "Nobody has supplied a count.", standing: "missing" };
  };
  const { grade } = site;
  const soil = site.soil?.[0];
  return [
    { id: "outline", label: "Outline", text: site.credit, standing: own ? "entered" : "published" },
    { id: "rain", label: "Rain", ...(site.rain ? { text: `Daily totals at ${site.rain.gauge}, 2015–2024.`, standing: "published" as const } : { text: "No near-complete gauge nearby.", standing: "missing" as const }) },
    { id: "count", label: "Spaces", ...spaces() },
    visited(
      "slope",
      "Slope",
      !grade
        ? { text: "No lidar reading.", standing: "missing" }
        : { text: grade.slope === null || grade.bearing === null ? "Lidar shows no single direction of fall." : `Falls ${slopePercent(grade.slope)} to the ${compass(grade.bearing)} in lidar.`, standing: "published" }
    ),
    visited("soil", "Soil", soil ? { text: `${soil.name}. ${soil.group ? `Hydrologic group ${soil.group}.` : "No hydrologic group on record."}`, standing: "published" } : { text: "No soil map reading.", standing: "missing" }),
    visited("drains", "Drains", { text: "Not on any public record.", standing: "missing" }),
  ];
}

/* --------------------------------------------------------------- files */

const FORMAT = "mannahatta-sites";
export const sitesFile = (records: SiteRecord[]): string => JSON.stringify({ format: FORMAT, version: 1, sites: records });

const str = (v: unknown, max = 600): v is string => typeof v === "string" && v.length <= max;
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const orNull = (v: unknown, ok: (v: unknown) => boolean): boolean => v === null || ok(v);
const each = (v: unknown, ok: (v: unknown) => boolean): v is unknown[] => Array.isArray(v) && v.every(ok);
const obj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Text and links. A link has to be https, so a file cannot carry a script. */
const statement = (v: unknown): boolean => each(v, (p) => str(p, 2000) || (obj(p) && str(p.text) && (p.href === undefined || (str(p.href, 2000) && p.href.startsWith("https://")))));

/** A file comes from outside, so its lot is checked field by field before any of it is shown. */
function isSite(v: unknown): v is BriefSite {
  if (!obj(v)) return false;
  const { ring, grade, soil, rain, params } = v;
  return (
    [v.name, v.location, v.outlineBasis, v.credit, v.retrievedAt, v.contentHash].every((t) => str(t)) &&
    (v.path === "/brief" || v.path === "/demos/parking-lot/brief") &&
    each(ring, (p) => each(p, num) && p.length === 2 && Math.abs(p[0] as number) <= 180 && Math.abs(p[1] as number) <= 90) &&
    ring.length >= 4 && ring.length <= 200 &&
    num(v.areaM2) && Math.abs(v.areaM2 / outlineAreaM2(ring.slice(0, -1) as LngLat[]) - 1) < 0.01 &&
    each(v.counts, (n) => Number.isInteger(n)) && each(v.records, statement) &&
    orNull(grade, (g) => obj(g) && orNull(g.slope, num) && orNull(g.bearing, num) && orNull(g.year, num) && [g.reliefFt, g.highCorner, g.lowCorner, g.cornerDropFt].every(num)) &&
    orNull(soil, (s) => each(s, (u) => obj(u) && str(u.name) && str(u.symbol) && num(u.share) && orNull(u.group, (t) => str(t)) && orNull(u.drainage, (t) => str(t)) && orNull(u.waterTableCm, num) && orNull(u.bedrockCm, num)) && s.length > 0) &&
    orNull(rain, (r) => obj(r) && str(r.gauge) && statement(r.statement) && each(r.dailyMm, (d) => d === null || num(d))) &&
    obj(params) && Object.values(params).every((t) => str(t, 4000)) && (v.planNote === undefined || str(v.planNote))
  );
}

const isScenario = (v: unknown): boolean => obj(v) && str(v.stormId) && [v.edgesPct, v.permeablePct].every(num) && [v.ownIn, v.gardenCost, v.pavingCost].every((n) => n === undefined || num(n)) && (v.ownBasis === undefined || str(v.ownBasis));
const isEntry = (v: unknown): boolean => obj(v) && str(v.at) && obj(v.event) && (!["saved", "proposed"].includes(v.event.kind as string) || isScenario(v.event.scenario));
const isRecord = (v: unknown): v is SiteRecord => obj(v) && str(v.id) && isSite(v.site) && each(v.log, isEntry);

export type FileResult = { ok: true; records: SiteRecord[] } | { ok: false; problem: string };

/** Reads a file somebody sent. All of it has to check out, or none of it is taken. */
export function readSitesFile(raw: string): FileResult {
  const no = (problem: string): FileResult => ({ ok: false, problem });
  try {
    const file = JSON.parse(raw) as { format?: unknown; version?: unknown; sites?: unknown };
    if (file?.format !== FORMAT || file.version !== 1 || !Array.isArray(file.sites)) return no("That is not a Sites file.");
    if (!file.sites.every(isRecord)) return no("A lot in that file could not be read.");
    for (const r of file.sites) {
      const read = readRecord(r);
      if (!read.ok) return no(`“${r.site.name.slice(0, 60)}” was changed outside the app at entry ${read.entry}. Nothing was added.`);
      if (r.id !== siteId(r.site)) return no("A lot in that file does not match its outline. Nothing was added.");
    }
    return { ok: true, records: file.sites };
  } catch {
    return no("That file could not be read.");
  }
}

export interface Merge {
  records: SiteRecord[];
  added: string[];
  updated: string[];
  /** Lots with different entries here and in the file. The one here is kept. */
  apart: string[];
}

const continues = (longer: SiteRecord, shorter: SiteRecord): boolean => shorter.log.every((e, i) => longer.log[i]?.hash === e.hash);

/** Takes a colleague's file in: new lots are added, and a longer history of the same lot replaces a shorter one. */
export function mergeSites(here: SiteRecord[], incoming: SiteRecord[]): Merge {
  const merge: Merge = { records: [...here], added: [], updated: [], apart: [] };
  for (const r of incoming) {
    const at = merge.records.findIndex((x) => x.id === r.id);
    if (at < 0) {
      merge.records.push(r);
      merge.added.push(r.site.name);
    } else if (continues(r, merge.records[at])) {
      if (r.log.length > merge.records[at].log.length) {
        merge.records[at] = r;
        merge.updated.push(r.site.name);
      }
    } else if (!continues(merge.records[at], r)) merge.apart.push(r.site.name);
  }
  return merge;
}
