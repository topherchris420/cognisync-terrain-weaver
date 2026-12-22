/**
 * The nearest NOAA daily rain gauge with a near-complete 2015–2024 record: the
 * same variable, network and years as the Central Park record behind the Queens
 * demonstration. Read from the Regional Climate Centers' ACIS service, which
 * needs no key and allows requests from a browser.
 */

import { MM_PER_INCH } from "./runoff";

const ACIS_URL = "https://data.rcc-acis.org";
export const RECORD_START = "2015-01-01";
export const RECORD_END = "2024-12-31";
const RECORD_DAYS = (Date.parse(RECORD_END) - Date.parse(RECORD_START)) / 86_400_000 + 1;

export const MAX_GAUGE_KM = 50;
/** A gauge missing more than one day in twenty is passed over for the next nearest. */
export const MAX_MISSING_SHARE = 0.05;
const MAX_TRIES = 6;
const TIMEOUT_MS = 20_000;

export interface GaugeRecord {
  /** Global Historical Climatology Network id, such as USW00094728. */
  id: string;
  /** As the network spells it. */
  name: string;
  distanceKm: number;
  /** One depth a day, mm. Null where there is no usable reading. */
  dailyMm: Array<number | null>;
}

interface StationMeta {
  name: string;
  ll: [number, number];
  sids: string[];
  valid_daterange?: Array<[string, string] | []>;
}

/**
 * One ACIS daily value, inches, as mm. "T" is a trace: rain was seen but was
 * under 0.01 in, which NOAA records as zero depth. "M" is missing. "S" and a
 * trailing "A" mean one reading covers several days, so no single day is known.
 */
export function readDepthMm(raw: unknown): number | null {
  if (raw === "T") return 0;
  if (typeof raw !== "string" || !/^\d+(\.\d+)?$/.test(raw)) return null;
  return Number(raw) * MM_PER_INCH;
}

export function kmBetween([lng1, lat1]: [number, number], [lng2, lat2]: [number, number]): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** ACIS lists a station's ids as "<id> <network>"; network 6 is GHCN. */
const ghcnId = (sids: string[]): string | undefined => sids.find((s) => / 6$/.test(s))?.split(" ")[0];

async function ask<T>(endpoint: string, query: object, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  if (signal?.aborted) stop();
  signal?.addEventListener("abort", stop);
  const timer = setTimeout(stop, TIMEOUT_MS);
  try {
    const res = await fetch(`${ACIS_URL}/${endpoint}?params=${encodeURIComponent(JSON.stringify(query))}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`The rain record service answered ${res.status}.`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

/** The ten-year record of one gauge, or null when it is too incomplete to use. */
export async function readGauge(id: string, from: [number, number], signal?: AbortSignal): Promise<GaugeRecord | null> {
  const body = await ask<{ error?: string; meta?: StationMeta; data?: Array<[string, unknown]> }>(
    "StnData",
    { sid: id, sdate: RECORD_START, edate: RECORD_END, elems: "pcpn", meta: "name,ll,sids" },
    signal
  );
  if (body.error || !body.meta?.ll || body.data?.length !== RECORD_DAYS) return null;
  const dailyMm = body.data.map(([, v]) => readDepthMm(v));
  if (dailyMm.filter((v) => v === null).length > MAX_MISSING_SHARE * RECORD_DAYS) return null;
  return { id: ghcnId(body.meta.sids) ?? id, name: body.meta.name, distanceKm: kmBetween(from, body.meta.ll), dailyMm };
}

/**
 * Nearest first, until one is complete enough. Null means the service answered
 * and has none within range; a failed request throws, so the two are not confused.
 */
export async function findGauge(at: [number, number], signal?: AbortSignal): Promise<GaugeRecord | null> {
  const [lng, lat] = at;
  const dLat = MAX_GAUGE_KM / 111;
  const dLng = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  // Two decimals (about 1 km) finds the same gauges without sending the site's exact position.
  const bbox = [lng - dLng, lat - dLat, lng + dLng, lat + dLat].map((v) => v.toFixed(2)).join(",");
  const body = await ask<{ meta?: StationMeta[] }>("StnMeta", { bbox, elems: "pcpn", sdate: RECORD_START, edate: RECORD_END, meta: "name,ll,sids,valid_daterange" }, signal);
  const near = (body.meta ?? [])
    .filter((m) => {
      const [start, end] = m.valid_daterange?.[0] ?? [];
      return start && end && start <= RECORD_START && end >= RECORD_END && ghcnId(m.sids);
    })
    .map((m) => ({ id: ghcnId(m.sids)!, km: kmBetween(at, m.ll) }))
    .filter((m) => m.km <= MAX_GAUGE_KM)
    .sort((a, b) => a.km - b.km)
    .slice(0, MAX_TRIES);
  for (const { id } of near) {
    const record = await readGauge(id, at, signal);
    if (record) return record;
  }
  return null;
}
