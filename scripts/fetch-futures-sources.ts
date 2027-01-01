/**
 * LIVE EXTERNAL DATA — opt-in only. Never run in CI.
 *
 *   NODE_USE_ENV_PROXY=1 npm run futures:fetch              # every source
 *   npm run futures:fetch -- energy ramps                    # some sources
 *   npm run futures:fetch -- --refresh                       # replace frozen fixtures
 *
 * Freezes the public records the urban futures lab adds to the substrate into
 * experiments/data/futures/. Unlike the substrate fixtures, records about
 * individual properties, ramps and sidewalks are AGGREGATED HERE and the rows
 * are never written: the fixture keeps the totals, the query, the row count
 * and the SHA-256 of the response, so a refetch can be compared without
 * publishing the rows. Complaints are counted per borough per day by the city's
 * own server; no individual complaint is ever downloaded.
 *
 * Existing fixtures are kept unless --refresh is passed.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { summarizeEnergy, summarizeRamps, type EnergyRow, type RampRow } from "@/lib/futures/aggregate";
import { mainPart, maskArea, maskGrid, pointInRings, ringsToLocal } from "@/lib/futures/geo";
import { FUTURES_PLACE, FUTURES_SERIES_END, FUTURES_SERIES_START } from "@/lib/futures/place";
import type { FuturesFixture } from "@/lib/futures/types";
import { contentHash, sha256Text } from "@/lib/urban-substrate/sha256";
import { toLocal } from "@/lib/urban-substrate/projection";
import { fetchWithRetry } from "./lib/http";

const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const OUT = resolve(ROOT, "experiments/data/futures");
const REFRESH = process.argv.includes("--refresh");
const RETRIEVED_AT = new Date().toISOString();
const NYC_TERMS = "NYC Open Data Terms of Use (https://www.nyc.gov/home/terms-of-use.page)";
const LIMIT = 50_000;

type Meta = Omit<FuturesFixture<unknown>["provenance"], "retrievedAt" | "contentHash">;

function write(name: string, provenance: Meta, data: unknown) {
  mkdirSync(OUT, { recursive: true });
  const body = { provenance: { ...provenance, retrievedAt: RETRIEVED_AT, contentHash: contentHash(data) }, data };
  writeFileSync(resolve(OUT, `${name}.json`), `${JSON.stringify(body, null, name === "series" || name === "boundary" ? undefined : 1)}\n`);
  console.log(`wrote ${name}.json (${provenance.recordsRead} records read)`);
}

async function text(url: string): Promise<string> {
  return (await fetchWithRetry(url)).text();
}

async function socrata<T>(host: string, id: string, params: Record<string, string>) {
  const url = `https://${host}/resource/${id}.json?${new URLSearchParams({ ...params, $limit: String(LIMIT) })}`;
  const body = await text(url);
  const rows = JSON.parse(body) as T[];
  if (!Array.isArray(rows)) throw new Error(`${id}: unexpected response`);
  if (rows.length >= LIMIT) throw new Error(`${id}: ${rows.length} rows hit the page limit.`);
  const view = (await (await fetchWithRetry(`https://${host}/api/views/${id}.json`)).json()) as { name: string; rowsUpdatedAt?: number };
  const version = view.rowsUpdatedAt ? `rowsUpdatedAt ${new Date(view.rowsUpdatedAt * 1000).toISOString()}` : null;
  return { url, rows, name: view.name, version, responseHash: sha256Text(body) };
}

type Multi = { type: "MultiPolygon"; coordinates: [number, number][][][] };
const wkt = (g: Multi) => `MULTIPOLYGON(${g.coordinates.map((p) => `(${p.map((r) => `(${r.map(([x, y]) => `${x} ${y}`).join(", ")})`).join(", ")})`).join(", ")})`;

/** The envelope of the boundary, so the query stays short; the boundary itself is applied here. */
function envelope(g: Multi): string {
  const points = g.coordinates.flat(2);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [w, e, s, n] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map((v) => Number(v.toFixed(6)));
  return wkt({ type: "MultiPolygon", coordinates: [[[[w, s], [e, s], [e, n], [w, n], [w, s]]]] });
}

let cached: Multi | null = null;
/** The Manhattan piece only; see mainPart. */
async function boundary(): Promise<Multi> {
  if (cached) return cached;
  const r = await socrata<{ ntaname: string; shape_area: string; the_geom: Multi }>("data.cityofnewyork.us", "9nt8-h7nd", {
    $select: "nta2020,ntaname,shape_area,the_geom",
    $where: `nta2020='${FUTURES_PLACE.nta}'`,
  });
  const whole = r.rows[0].the_geom;
  const main = mainPart(whole).rings[0].length;
  cached = { type: "MultiPolygon", coordinates: whole.coordinates.filter((polygon) => polygon[0].length === main) };
  if (cached.coordinates.length !== 1) throw new Error("boundary: could not tell the main piece apart.");
  return cached;
}

const sources: Record<string, () => Promise<void>> = {
  async boundary() {
    const r = await socrata<{ nta2020: string; ntaname: string; shape_area: string; the_geom: Multi }>("data.cityofnewyork.us", "9nt8-h7nd", {
      $select: "nta2020,ntaname,shape_area,the_geom",
      $where: `nta2020='${FUTURES_PLACE.nta}'`,
    });
    const row = r.rows[0];
    write(
      "boundary",
      {
        sourceId: "nyc-nta-2020", source: r.name, provider: "NYC Department of City Planning", url: "https://data.cityofnewyork.us/d/9nt8-h7nd",
        query: r.url, datasetVersion: r.version, responseHash: r.responseHash, recordsRead: r.rows.length, license: NYC_TERMS, evidence: "reference",
        method: "Boundary as returned, for one Neighborhood Tabulation Area.",
        caveats: ["An NTA is a statistical area made of census tracts. It is not how every resident would draw the neighborhood.", "The official area also holds six slivers on the Brooklyn shore. The lab leaves them out of every count it makes."],
      },
      { nta: row.nta2020, name: row.ntaname, areaFt2: Number(row.shape_area), geometry: row.the_geom },
    );
  },

  async energy() {
    const r = await socrata<EnergyRow>("data.cityofnewyork.us", "5zyy-y8am", {
      $select: "property_id,parent_property_id,primary_property_type_self,site_eui_kbtu_ft,site_energy_use_kbtu,property_gfa_self_reported",
      $where: `nta2020='${FUTURES_PLACE.nta}' AND report_year=2025`,
      $order: "property_id",
    });
    write(
      "energy",
      {
        sourceId: "nyc-ll84", source: r.name, provider: "NYC Department of Buildings and Mayor's Office of Climate and Environmental Justice", url: "https://data.cityofnewyork.us/d/5zyy-y8am",
        query: r.url, datasetVersion: r.version, responseHash: r.responseHash, recordsRead: r.rows.length, license: NYC_TERMS, evidence: "reported",
        method: "Report year 2025 (calendar 2024). Campus children whose parent also reports are dropped so energy is not counted twice; rows without floor area or energy, and rows outside 10–500 kBtu per square foot, are dropped and counted. Summed by use; a group with fewer than 10 properties is folded into 'other'.",
        caveats: ["Self-reported by owners; the city does not audit every filing.", "Only buildings over 25,000 square feet must report, so smaller buildings are missing."],
      },
      summarizeEnergy(r.rows),
    );
  },

  async ramps() {
    const geom = await boundary();
    const rings = ringsToLocal(geom);
    const r = await socrata<RampRow & { the_geom: { coordinates: [number, number] } }>("data.cityofnewyork.us", "ufzp-rrqu", {
      $select: "the_geom,ramp_running_slope_total,dws_conditions,geocyclora",
      $where: `intersects(the_geom, '${envelope(geom)}')`,
      $order: "rampid",
    });
    const inside = r.rows.filter((row) => row.the_geom && pointInRings(toLocal(...row.the_geom.coordinates), rings));
    write(
      "ramps",
      {
        sourceId: "nyc-pedestrian-ramps", source: r.name, provider: "NYC Department of Transportation", url: "https://data.cityofnewyork.us/d/ufzp-rrqu",
        query: r.url, datasetVersion: r.version, responseHash: r.responseHash, recordsRead: r.rows.length, license: NYC_TERMS, evidence: "measured",
        method: "Ramps whose point lies inside the boundary. Passes the screen when the running slope is at most 8.33% (1:12) and the tactile warning surface is recorded in good condition. A slope of 999 is a missing-value code and is not counted as measured.",
        caveats: ["The city states these measurements are not indicative of ADA compliance. This is a screen of two survey fields, not an accessibility finding.", "Ramps rebuilt since the survey are not reflected."],
      },
      summarizeRamps(inside),
    );
  },

  async sidewalks() {
    const geom = await boundary();
    const r = await socrata<{ the_geom: Multi }>("data.cityofnewyork.us", "52n9-sdep", {
      $select: "the_geom,source_id", $where: `intersects(the_geom, '${envelope(geom)}')`, $order: "source_id",
    });
    const cellM = 1;
    write(
      "sidewalks",
      {
        sourceId: "nyc-planimetric-sidewalk", source: r.name, provider: "NYC Office of Technology and Innovation", url: "https://data.cityofnewyork.us/d/52n9-sdep",
        query: r.url, datasetVersion: r.version, responseHash: r.responseHash, recordsRead: r.rows.length, license: NYC_TERMS, evidence: "measured",
        method: `Area of sidewalk polygons inside the boundary, counted on a ${cellM} m grid.`,
        caveats: ["Includes sidewalk taken up by stairs, stands, scaffolding and planters; clear walking width is not recorded.", "Plazas and the Battery Park City esplanade are separate layers and are not included."],
      },
      { areaM2: Math.round(maskArea(r.rows.map((row) => ringsToLocal(row.the_geom)), ringsToLocal(geom), cellM)), cellM },
    );
  },

  async "green-infrastructure"() {
    const geom = await boundary();
    const rings = ringsToLocal(geom);
    const r = await socrata<{ the_geom: { coordinates: [number, number] }; asset_type: string; status_gro?: string; status: string }>("data.cityofnewyork.us", "df32-vzax", {
      $select: "the_geom,asset_type,status,status_gro", $where: `intersects(the_geom, '${envelope(geom)}')`, $order: "asset_id",
    });
    const counts: Record<string, number> = {};
    for (const row of r.rows) {
      if (!row.the_geom || !pointInRings(toLocal(...row.the_geom.coordinates), rings)) continue;
      const key = `${row.asset_type}, ${row.status.toLowerCase()}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    write(
      "green-infrastructure",
      {
        sourceId: "nyc-dep-green-infrastructure", source: r.name, provider: "NYC Department of Environmental Protection", url: "https://data.cityofnewyork.us/d/df32-vzax",
        query: r.url, datasetVersion: r.version, responseHash: r.responseHash, recordsRead: r.rows.length, license: NYC_TERMS, evidence: "reported",
        method: "Assets inside the boundary, counted by type and status.",
        caveats: ["Only assets the city's program tracks. Private planted roofs built outside it are missing."],
      },
      Object.fromEntries(Object.entries(counts).sort(([a], [b]) => (a < b ? -1 : 1))),
    );
  },

  async canopy() {
    const r = await socrata<{ year: string; canopy_coverage_percent: string }>("data.cityofnewyork.us", "mzcd-fznk", {
      $select: "year,canopy_coverage_percent,publication_date", $where: "ntaname='Financial District-Battery Park City'", $order: "year",
    });
    const share = (year: string) => Math.round(Number(r.rows.find((row) => row.year === year)?.canopy_coverage_percent) * 100) / 100;
    write(
      "canopy",
      {
        sourceId: "nyc-canopy-forecast", source: r.name, provider: "NYC Mayor's Office of Management and Budget; NYC Parks", url: "https://data.cityofnewyork.us/d/mzcd-fznk",
        query: r.url, datasetVersion: r.version, responseHash: r.responseHash, recordsRead: r.rows.length, license: NYC_TERMS, evidence: "measured",
        method: "Share of the neighborhood under tree canopy from the city's 2021 lidar survey. The same table's later years are the city's own projection and are kept apart.",
        caveats: ["Canopy includes trees in parks and private yards, not only street trees.", "The city's later-year figures assume landowners keep and expand their trees.", "The share is the city's own, for the whole official area, including its slivers on the Brooklyn shore."],
      },
      { surveyYear: 2021, canopyPct: share("2021"), cityProjection: [2030, 2040, 2050, 2055].map((year) => ({ year, canopyPct: share(String(year)) })) },
    );
  },

  async "sandy-zone"() {
    const geom = await boundary();
    const r = await socrata<{ the_geom: Multi; demsource?: string; sourcedata?: string; verified?: string }>("data.cityofnewyork.us", "5xsi-dfpx", {
      $select: "the_geom,demsource,sourcedata,verified", $where: `intersects(the_geom, '${envelope(geom)}')`, $order: "id",
    });
    const cellM = 4;
    const grid = maskGrid(r.rows.map((row) => ringsToLocal(row.the_geom)), ringsToLocal(geom), cellM);
    write(
      "sandy-zone",
      {
        sourceId: "nyc-sandy-inundation", source: r.name, provider: "FEMA Modeling Task Force, published by NYC", url: "https://data.cityofnewyork.us/d/5xsi-dfpx",
        query: r.url, datasetVersion: r.version, responseHash: r.responseHash, recordsRead: r.rows.length, license: NYC_TERMS, evidence: "reference",
        method: `The mapped zone rasterised to ${cellM} m cells over the neighborhood's extent and stored as run lengths, starting with cells outside the zone. Source fields: ${[...new Set(r.rows.map((row) => [row.sourcedata, row.demsource, row.verified].filter(Boolean).join(" / ")))].join("; ") || "none given"}.`,
        caveats: ["Drawn after the storm from high-water marks and a terrain model, so it is itself partly modeled and shares the terrain's errors.", "It shows where water reached, not how deep it was or whether a building was damaged."],
      },
      grid,
    );
  },

  async stations() {
    const r = await socrata<Record<string, string>>("data.ny.gov", "39hk-dx4f", {
      $select: "complex_id,stop_name,daytime_routes,ada,gtfs_latitude,gtfs_longitude",
      $where: "gtfs_latitude between 40.692 and 40.7235 and gtfs_longitude between -74.024 and -73.99", $order: "gtfs_stop_id",
    });
    write(
      "stations",
      {
        sourceId: "mta-subway-stations", source: r.name, provider: "Metropolitan Transportation Authority", url: "https://data.ny.gov/d/39hk-dx4f",
        query: r.url, datasetVersion: r.version, responseHash: r.responseHash, recordsRead: r.rows.length, license: "data.ny.gov Terms of Use (https://data.ny.gov/download/77gx-ii52/application/pdf)", evidence: "reported",
        method: "Station points and the ADA field as returned: 1 fully accessible, 2 partially, 0 not.",
        caveats: ["A station is one point near its middle, not its entrances or elevators.", "An accessible station is not accessible on a day its elevator is out of service."],
      },
      r.rows.map((s) => ({ complexId: s.complex_id, name: s.stop_name, routes: s.daytime_routes, ada: Number(s.ada), lat: Number(s.gtfs_latitude), lon: Number(s.gtfs_longitude) })),
    );
  },

  async series() {
    const descriptors = ["Street Flooding (SJ)", "Catch Basin Clogged/Flooding (Use Comments) (SC)"];
    const where = (from: string, to: string) => `borough='MANHATTAN' AND descriptor in(${descriptors.map((d) => `'${d}'`).join(",")}) AND created_date >= '${from}T00:00:00' AND created_date < '${to}T00:00:00'`;
    const select = { $select: "date_trunc_ymd(created_date) as day,count(*) as n", $group: "day", $order: "day" };
    const end = new Date(`${FUTURES_SERIES_END}T00:00:00Z`);
    const after = new Date(end.getTime() + 86_400_000).toISOString().slice(0, 10);
    const old = await socrata<{ day: string; n: string }>("data.cityofnewyork.us", "76ig-c548", { ...select, $where: where(FUTURES_SERIES_START, "2020-01-01") });
    const recent = await socrata<{ day: string; n: string }>("data.cityofnewyork.us", "erm2-nwe9", { ...select, $where: where("2020-01-01", after) });

    const acisUrl = `https://data.rcc-acis.org/StnData?${new URLSearchParams({ params: JSON.stringify({ sid: "NYC", sdate: FUTURES_SERIES_START, edate: FUTURES_SERIES_END, elems: "pcpn", output: "json" }) })}`;
    const acisText = await text(acisUrl);
    const acis = (JSON.parse(acisText) as { data: [string, string][] }).data;

    const tideTexts: string[] = [];
    const tide = new Map<string, number>();
    for (let year = Number(FUTURES_SERIES_START.slice(0, 4)); year <= Number(FUTURES_SERIES_END.slice(0, 4)); year += 1) {
      const last = `${year}1231` < FUTURES_SERIES_END.replaceAll("-", "") ? `${year}1231` : FUTURES_SERIES_END.replaceAll("-", "");
      const url = `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?station=8518750&product=high_low&datum=NAVD&units=english&time_zone=lst&format=json&begin_date=${year}0101&end_date=${last}`;
      const body = await text(url);
      tideTexts.push(body);
      const parsed = JSON.parse(body) as { data?: Array<{ t: string; v: string; ty: string }>; error?: { message: string } };
      if (!parsed.data) throw new Error(`tide ${year}: ${parsed.error?.message}`);
      for (const row of parsed.data) {
        if (!row.ty.startsWith("H")) continue;
        const value = Number(row.v);
        if (row.v === "" || !Number.isFinite(value)) continue;
        const day = row.t.slice(0, 10);
        tide.set(day, Math.max(tide.get(day) ?? -Infinity, value));
      }
    }

    const complaints = new Map([...old.rows, ...recent.rows].map((row) => [row.day.slice(0, 10), Number(row.n)]));
    const rain = new Map(acis.map(([day, value]) => [day, value === "T" ? 0 : value === "M" ? null : Number(value)]));
    const days: string[] = [];
    for (let t = Date.parse(`${FUTURES_SERIES_START}T00:00:00Z`); t <= end.getTime(); t += 86_400_000) days.push(new Date(t).toISOString().slice(0, 10));
    write(
      "series",
      {
        sourceId: "futures-daily-series", source: "Three daily public records for Manhattan and the Battery", provider: "NYC 311; NOAA Regional Climate Centers (ACIS); NOAA Tides & Currents", url: "https://data.cityofnewyork.us/d/erm2-nwe9",
        query: [old.url, recent.url, acisUrl, "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?station=8518750&product=high_low&datum=NAVD&units=english&time_zone=lst (one request per year)"].join(" | "),
        datasetVersion: `${old.version}; ${recent.version}`, responseHash: sha256Text([old.responseHash, recent.responseHash, sha256Text(acisText), ...tideTexts.map(sha256Text)].join("\n")),
        recordsRead: old.rows.length + recent.rows.length + acis.length + tide.size, license: `${NYC_TERMS}; NOAA data are public domain`, evidence: "reported",
        method: "Flooding complaints: 311 street-flooding and clogged-catch-basin complaints in Manhattan, counted per day by the city's server. Rain: daily total at Central Park, inches, trace as zero. Tide: the day's highest recorded high water at the Battery, feet NAVD88.",
        caveats: ["A complaint is a person deciding to report. More complaints can mean more flooding, or more reporting.", "Days without a complaint are zeros; days without a rain or tide reading are blank.", "Rain is measured about 8 km north of the neighborhood."],
      },
      { start: FUTURES_SERIES_START, end: FUTURES_SERIES_END, days: days.length, complaints: days.map((d) => complaints.get(d) ?? 0), rainIn: days.map((d) => rain.get(d) ?? null), highTideFt: days.map((d) => tide.get(d) ?? null) },
    );
  },
};

const named = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const unknown = named.filter((n) => !(n in sources));
if (unknown.length) {
  console.error(`Unknown source ${unknown.join(", ")}. Known: ${Object.keys(sources).join(", ")}`);
  process.exit(2);
}
for (const name of named.length ? named : Object.keys(sources)) {
  if (!REFRESH && existsSync(resolve(OUT, `${name}.json`))) {
    console.log(`kept ${name}.json (frozen; pass --refresh to replace)`);
    continue;
  }
  await sources[name]();
}
