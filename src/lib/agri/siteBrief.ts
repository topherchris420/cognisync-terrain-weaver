/**
 * A field brief for a lot the visitor outlines. This file supplies the site:
 * an outline, its area and the nearest usable rain gauge. The comparison is
 * the one in ./parkingFieldBrief, unchanged.
 *
 * Nothing is stored. The outline travels in the link, so reopening the link
 * rebuilds the same brief.
 */

import { stableHash } from "@/lib/counterfactual/hashing";
import { gaugeDataUrl, type BriefSite, type Statement } from "./parkingFieldBrief";
import type { GaugeRecord } from "./gaugeRain";
import { gradeStatement, soilStatement, type GradeRecord, type Lookup, type SoilUnit } from "./groundRecords";

export type LngLat = [number, number];

export const MAX_CORNERS = 40;
/** One lot: 1,000 ft² to 10 acres. Larger areas drain to several places and this screen treats them as one. */
export const MIN_AREA_M2 = 93;
export const MAX_AREA_M2 = 40_469;

/* ------------------------------------------------------------- geometry */

/** Metres per degree of longitude and latitude on the WGS84 ellipsoid. */
export function metresPerDegree(lat: number): [number, number] {
  const a = 6378137;
  const e2 = 0.00669437999014;
  const rad = Math.PI / 180;
  const w = 1 - e2 * Math.sin(lat * rad) ** 2;
  return [((a * Math.cos(lat * rad)) / Math.sqrt(w)) * rad, ((a * (1 - e2)) / w ** 1.5) * rad];
}

/** Corners in metres from the first one, x east and y north. */
export function toMetres(corners: LngLat[]): LngLat[] {
  if (!corners.length) return [];
  const [lng0, lat0] = corners[0];
  const [mx, my] = metresPerDegree(lat0);
  return corners.map(([lng, lat]) => [(lng - lng0) * mx, (lat - lat0) * my]);
}

export function outlineAreaM2(corners: LngLat[]): number {
  const p = toMetres(corners);
  return Math.abs(p.reduce((sum, [x, y], i) => sum + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y, 0)) / 2;
}

/** True when two sides of the outline cross or touch away from a shared corner. */
export function sidesCross(corners: LngLat[]): boolean {
  const p = toMetres(corners);
  const n = p.length;
  const turn = (a: LngLat, b: LngLat, c: LngLat) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const [a, b, c, d] = [p[i], p[(i + 1) % n], p[j], p[(j + 1) % n]];
      if (turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0) return true;
    }
  return false;
}

/** Area over perimeter squared for a strip about 50 times longer than it is wide. */
const SLIVER = 0.005;

function perimeterM(corners: LngLat[]): number {
  const p = toMetres(corners);
  return p.reduce((sum, [x, y], i) => sum + Math.hypot(p[(i + 1) % p.length][0] - x, p[(i + 1) % p.length][1] - y), 0);
}

/** Why an outline cannot be used yet, or null when it can. */
export function outlineProblem(corners: LngLat[]): string | null {
  if (corners.length < 3) return `Mark at least three corners. ${corners.length} so far.`;
  if (sidesCross(corners)) return "Two sides cross. Move a corner, or undo and go around the edge in order.";
  const area = outlineAreaM2(corners);
  if (area < MIN_AREA_M2) return "That is under 1,000 ft². Zoom in and mark the edge of the pavement.";
  if (area > MAX_AREA_M2) return "That is over 10 acres. Outline one lot, or the part that drains together.";
  if (area < SLIVER * perimeterM(corners) ** 2) return "That outline is too thin to be a lot. Check the corners.";
  return null;
}

/* ----------------------------------------------------------- link codec */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/** Six decimal places: about 10 cm. */
const SCALE = 1e6;

/** What the link can carry, about 10 cm. Corners are stored this way so the drawing and the brief measure the same outline. */
export const snapCorner = ([lng, lat]: LngLat): LngLat => [Math.round(lng * SCALE) / SCALE, Math.round(lat * SCALE) / SCALE];

/**
 * Corners as differences from the previous corner, five bits to a character,
 * in characters that need no escaping in a link. Eight corners take about 55.
 */
export function encodeOutline(corners: LngLat[]): string {
  let out = "";
  let previous = [0, 0];
  for (const corner of corners) {
    const now = corner.map((v) => Math.round(v * SCALE));
    now.forEach((v, i) => {
      const d = v - previous[i];
      let n = d < 0 ? -2 * d - 1 : 2 * d;
      do {
        const more = n >= 32;
        out += ALPHABET[(n % 32) + (more ? 32 : 0)];
        n = Math.floor(n / 32);
      } while (n > 0);
    });
    previous = now;
  }
  return out;
}

/** Null when the text is not an outline. Nothing is repaired or guessed. */
export function decodeOutline(text: string): LngLat[] | null {
  const values: number[] = [];
  let n = 0;
  let place = 1;
  for (const char of text) {
    const code = ALPHABET.indexOf(char);
    if (code < 0 || place > 32 ** 6) return null;
    n += (code % 32) * place;
    if (code >= 32) {
      place *= 32;
      continue;
    }
    values.push(n % 2 ? -(n + 1) / 2 : n / 2);
    n = 0;
    place = 1;
  }
  if (place !== 1 || !values.length || values.length % 2 || values.length > 2 * MAX_CORNERS) return null;
  const corners: LngLat[] = [];
  let [lng, lat] = [0, 0];
  for (let i = 0; i < values.length; i += 2) {
    lng += values[i];
    lat += values[i + 1];
    corners.push([lng / SCALE, lat / SCALE]);
  }
  return corners.every(([x, y]) => Math.abs(x) <= 180 && Math.abs(y) <= 85) ? corners : null;
}

/* ----------------------------------------------------------------- site */

/** Fits one line of the printed heading. */
export const NAME_LIMIT = 50;

/** What a visitor supplies about a lot. */
export interface OwnSite {
  corners: LngLat[];
  name: string;
  /** Null when no count was given; it is never filled in. */
  spaces: number | null;
}

/** Reads a brief link. `spaces` that is present but unreadable is reported as missing, not guessed. */
export function readOwnSite(params: URLSearchParams): OwnSite | null {
  const corners = decodeOutline(params.get("outline") ?? "");
  if (!corners || outlineProblem(corners)) return null;
  return { corners, name: cleanName(params.get("name") ?? ""), spaces: readSpaces(params.get("spaces") ?? "") };
}

export const cleanName = (raw: string): string => raw.replace(/\s+/g, " ").trim().slice(0, NAME_LIMIT);

export function readSpaces(raw: string): number | null {
  return /^[1-9]\d{0,3}$/.test(raw.trim()) ? Number(raw) : null;
}

export function ownSiteParams(site: OwnSite): Record<string, string> {
  return {
    outline: encodeOutline(site.corners),
    ...(site.name ? { name: site.name } : {}),
    ...(site.spaces === null ? {} : { spaces: String(site.spaces) }),
  };
}

export function middleOf(corners: LngLat[]): LngLat {
  const mid = (axis: 0 | 1) => {
    const v = corners.map((c) => c[axis]);
    return (Math.min(...v) + Math.max(...v)) / 2;
  };
  return [mid(0), mid(1)];
}

const KM_PER_MILE = 1.609344;

export interface GroundLookups {
  soil: Lookup<SoilUnit[]>;
  grade: Lookup<GradeRecord>;
}
const NOT_READ: GroundLookups = { soil: { status: "loading" }, grade: { status: "loading" } };

/** `gauge` is null when none was usable; the published storm still works. `now` is when the outline and records were read. */
export function ownBriefSite(site: OwnSite, gauge: GaugeRecord | null, now: Date, ground: GroundLookups = NOT_READ): BriefSite {
  const [lng, lat] = middleOf(site.corners);
  const ring: LngLat[] = [...site.corners, site.corners[0]];
  const missing = gauge ? gauge.dailyMm.filter((v) => v === null).length : 0;
  const statement: Statement = gauge
    ? [
        "Rain: ",
        { text: `NOAA gauge ${gauge.id}`, href: gaugeDataUrl(gauge.id) },
        `, ${gauge.name}, about ${Math.max(1, Math.round(gauge.distanceKm / KM_PER_MILE))} mi (${Math.max(1, Math.round(gauge.distanceKm))} km) away, retrieved ${now.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}. ${missing ? `${missing} of ${gauge.dailyMm.length.toLocaleString("en-US")} days have no usable reading and are left out.` : "No missing days."}`,
      ]
    : [];
  return {
    name: site.name || "Unnamed lot",
    location: `${Math.abs(lat).toFixed(5)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lng).toFixed(5)}° ${lng < 0 ? "W" : "E"}`,
    areaM2: outlineAreaM2(site.corners),
    ring,
    outlineBasis: "inside an outline drawn by hand on satellite imagery",
    credit: "Outline drawn by the preparer over Esri World Imagery; not surveyed.",
    counts: site.spaces === null ? [] : [site.spaces],
    records: [
      site.spaces === null
        ? [{ text: "No parking count.", strong: true }, " None was supplied, so none is shown. Count the stalls on site."]
        : [{ text: "One parking count.", strong: true }, ` ${site.spaces.toLocaleString("en-US")} ${site.spaces === 1 ? "space" : "spaces"}, entered by the preparer and not checked against a second source.`],
      soilStatement(ground.soil),
      gradeStatement(ground.grade),
    ],
    grade: ground.grade.status === "ready" ? ground.grade.record : null,
    soil: ground.soil.status === "ready" ? ground.soil.record : null,
    rain: gauge && { gauge: gauge.name, dailyMm: gauge.dailyMm, statement },
    planNote: "; your local rule may differ",
    retrievedAt: now.toISOString(),
    contentHash: stableHash({ ring, gauge: gauge && { id: gauge.id, dailyMm: gauge.dailyMm }, ground }),
    path: "/brief",
    params: { ...ownSiteParams(site), ...(gauge ? { gauge: gauge.id } : {}) },
  };
}
