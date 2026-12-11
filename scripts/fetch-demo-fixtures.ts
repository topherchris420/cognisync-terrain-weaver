/**
 * LIVE EXTERNAL DATA — opt-in only. Never run in CI.
 *
 *   NODE_USE_ENV_PROXY=1 npm run demos:fetch              # everything
 *   NODE_USE_ENV_PROXY=1 npm run demos:fetch -- vineyard  # one group: vineyard | parking
 *   NODE_USE_ENV_PROXY=1 npm run demos:fetch -- vineyard --limit 6   # quick trial
 *
 * Freezes the data behind the guided demonstrations into
 * public/data/demos/*.json. Every file carries sources, queries, licences,
 * retrieval time and a content hash. The demos read only these files, so
 * what a visitor sees cannot change because a server changed; re-fetching is
 * a deliberate act that shows up as a diff.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fromUrl } from "geotiff";
import { stableHash } from "@/lib/counterfactual/hashing";
import { tmForward, utmFromEpsg, type TransverseMercator } from "@/lib/agri/projection";
import { encodeIndex, isClearPixel, ndmi, ndre, ndvi, quantileSorted, reflectance, sentinel2Offset, summarize } from "@/lib/agri/spectral";
import { circularMeanDeg, compassLabel, hornSlopeAspect } from "@/lib/agri/terrain";
import { epicErodibility, hydrologicSoilGroup, textureClass } from "@/lib/agri/soil";
import { hargreavesEt0, STANDARD_LAPSE_C_PER_M } from "@/lib/agri/water";
import { dayOfYear } from "@/lib/agri/seasonal";
import { fetchWithRetry } from "./lib/http";
import { decodePng } from "./lib/png";

const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const OUT = resolve(ROOT, "public/data/demos");
const RETRIEVED_AT = new Date().toISOString();
const UA = { "user-agent": "mannahatta-research-fixture" };

const args = process.argv.slice(2);
const groups = args.filter((a) => !a.startsWith("--") && !/^\d+$/.test(a));
const limitIndex = args.indexOf("--limit");
const LIMIT = limitIndex >= 0 ? Number(args[limitIndex + 1]) : Infinity;
const want = (g: string) => groups.length === 0 || groups.includes(g);

interface Source {
  name: string;
  url: string;
  query?: string;
  license: string;
  attribution: string;
  evidence: "measured" | "reference" | "reported";
}

function write(file: string, sources: Source[], method: string[], caveats: string[], data: unknown) {
  const path = resolve(OUT, file);
  mkdirSync(dirname(path), { recursive: true });
  const body = {
    provenance: { generator: "scripts/fetch-demo-fixtures.ts", retrievedAt: RETRIEVED_AT, sources, method, caveats, contentHash: stableHash(data) },
    data,
  };
  writeFileSync(path, `${JSON.stringify(body)}\n`);
  console.log(`wrote public/data/demos/${file}`);
}

/** One way with its node coordinates, from the OpenStreetMap API (no Overpass dependency). */
async function osmWay(id: number) {
  const res = await fetchWithRetry(`https://api.openstreetmap.org/api/0.6/way/${id}/full.json`, 4, { headers: UA });
  const json = (await res.json()) as { elements: Array<{ type: string; id: number; lat?: number; lon?: number; nodes?: number[]; tags?: Record<string, string> }> };
  const way = json.elements.find((e) => e.type === "way" && e.id === id);
  if (!way?.nodes) throw new Error(`OSM way ${id} not found`);
  const nodes = new Map(json.elements.filter((e) => e.type === "node").map((n) => [n.id, [n.lon!, n.lat!] as [number, number]]));
  return { id, tags: way.tags ?? {}, ring: way.nodes.map((n) => nodes.get(n)!).map(([lon, lat]) => [round(lon, 7), round(lat, 7)] as [number, number]) };
}

const round = (v: number, d = 4): number => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : NaN);

function pointInRing(x: number, y: number, ring: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Geodesic polygon area on the projected plane (UTM scale error < 0.1 % here). */
function ringAreaM2(ring: Array<[number, number]>, tm: TransverseMercator): number {
  const xy = ring.map(([lon, lat]) => tmForward(tm, lon, lat));
  let a = 0;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) a += (xy[j][0] + xy[i][0]) * (xy[j][1] - xy[i][1]);
  return Math.abs(a / 2);
}

function centroid(ring: Array<[number, number]>): [number, number] {
  const pts = ring.slice(0, -1);
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

// ---------------------------------------------------------------- vineyard

const VINEYARD_WAY = 1053288841;
const S2_TILE = "MGRS-38TNM";
const S2_EPSG = 32638;
const START = "2019-01-01";
const END = "2026-11-30";
const PAD_PX = 24; // 240 m of context around the field on the 10 m grid

interface StacItem {
  id: string;
  properties: Record<string, unknown>;
  assets: Record<string, { href: string; "raster:bands"?: Array<{ scale?: number; offset?: number; nodata?: number }> }>;
}

async function stacSearch(ring: Array<[number, number]>): Promise<StacItem[]> {
  const items: StacItem[] = [];
  let body: Record<string, unknown> | null = {
    collections: ["sentinel-2-l2a"],
    intersects: { type: "Polygon", coordinates: [ring] },
    datetime: `${START}T00:00:00Z/${END}T23:59:59Z`,
    query: { "eo:cloud_cover": { lt: 60 }, "grid:code": { eq: S2_TILE } },
    limit: 200,
  };
  let url = "https://earth-search.aws.element84.com/v1/search";
  while (body) {
    const res = await fetchWithRetry(url, 3, { method: "POST", headers: { ...UA, "content-type": "application/json" }, body: JSON.stringify(body) });
    const page = (await res.json()) as { features: StacItem[]; links?: Array<{ rel: string; href: string; body?: Record<string, unknown> }> };
    items.push(...page.features);
    const next = page.links?.find((l) => l.rel === "next");
    body = next?.body ?? null;
    if (next) url = next.href;
  }
  // Keep the latest processing of each acquisition (ids end _0_L2A, _1_L2A …).
  const byKey = new Map<string, StacItem>();
  for (const it of items) {
    const key = it.id.replace(/_\d+_L2A$/, "");
    const prev = byKey.get(key);
    if (!prev || it.id > prev.id) byKey.set(key, it);
  }
  return [...byKey.values()].sort((a, b) => String(a.properties.datetime).localeCompare(String(b.properties.datetime)));
}

interface GridSpec {
  x0: number; // UTM easting of the grid's west edge
  y0: number; // UTM northing of the grid's north edge
  cols: number;
  rows: number;
}

async function readWindow(href: string, grid: GridSpec, cellM: 10 | 20): Promise<Uint16Array> {
  const tiff = await fromUrl(href);
  const img = await tiff.getImage();
  const [ox, oy] = img.getOrigin();
  const [rx] = img.getResolution();
  if (Math.abs(rx - cellM) > 1e-6) throw new Error(`Unexpected resolution ${rx} for ${href}`);
  const c0 = Math.round((grid.x0 - ox) / cellM);
  const r0 = Math.round((oy - grid.y0) / cellM);
  const cols = (grid.cols * 10) / cellM;
  const rows = (grid.rows * 10) / cellM;
  const data = (await img.readRasters({ window: [c0, r0, c0 + cols, r0 + rows], samples: [0], interleave: true })) as unknown as Uint16Array;
  return data;
}

/** Nearest-neighbour 20 m → 10 m (each 20 m pixel covers 2 × 2 grid cells). */
function upsample(src: Uint16Array, grid: GridSpec): Uint16Array {
  const out = new Uint16Array(grid.cols * grid.rows);
  const sc = grid.cols / 2;
  for (let r = 0; r < grid.rows; r += 1) for (let c = 0; c < grid.cols; c += 1) out[r * grid.cols + c] = src[(r >> 1) * sc + (c >> 1)];
  return out;
}

const offsetLog = { alreadyApplied: 0, metadata: 0, baselineDefault: 0, metadataDisagreed: 0 };

function bandScaling(item: StacItem, asset: string): { scale: number; offset: number; flag?: string } {
  const d = sentinel2Offset(item.properties, item.assets[asset]["raster:bands"]?.[0]);
  return { scale: d.scale, offset: d.offset, flag: d.metadataDisagrees ? d.basis : undefined };
}

async function pool<T, R>(items: T[], size: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    })
  );
  return out;
}

async function vineyard() {
  const tm = utmFromEpsg(S2_EPSG);
  const site = await osmWay(VINEYARD_WAY);
  const ring = site.ring;
  const areaHa = ringAreaM2(ring, tm) / 10_000;
  const [clon, clat] = centroid(ring);
  console.log(`vineyard: OSM way ${VINEYARD_WAY}, ${areaHa.toFixed(1)} ha, ${site.tags.landuse}`);

  // 10 m grid aligned to the Sentinel-2 tile (origin 499980, 4700040), even-aligned for 20 m bands.
  const xy = ring.map(([lon, lat]) => tmForward(tm, lon, lat));
  const minX = Math.min(...xy.map((p) => p[0]));
  const maxX = Math.max(...xy.map((p) => p[0]));
  const minY = Math.min(...xy.map((p) => p[1]));
  const maxY = Math.max(...xy.map((p) => p[1]));
  const align = (v: number, origin: number, dir: 1 | -1) => origin + dir * Math.floor((dir * (v - origin)) / 20) * 20;
  const x0 = align(minX, 499980, 1) - PAD_PX * 10;
  const y0 = 4700040 - Math.floor((4700040 - maxY) / 20) * 20 + PAD_PX * 10;
  let cols = Math.ceil((maxX - x0) / 10) + PAD_PX;
  let rows = Math.ceil((y0 - minY) / 10) + PAD_PX;
  cols += cols % 2;
  rows += rows % 2;
  const grid: GridSpec = { x0, y0, cols, rows };
  const ringXY = xy as Array<[number, number]>;
  const mask = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r += 1)
    for (let c = 0; c < cols; c += 1) mask[r * cols + c] = pointInRing(x0 + (c + 0.5) * 10, y0 - (r + 0.5) * 10, ringXY) ? 1 : 0;
  const fieldPixels = mask.reduce((s, v) => s + v, 0);
  console.log(`grid ${cols}×${rows}, ${fieldPixels} field pixels`);

  let items = await stacSearch(ring);
  console.log(`STAC: ${items.length} acquisitions on ${S2_TILE} with tile cloud < 60 %`);
  items = items.filter((it) => {
    const m = Number(String(it.properties.datetime).slice(5, 7));
    return m >= 3 && m <= 11;
  });
  if (Number.isFinite(LIMIT)) items = items.filter((_, i) => i % Math.ceil(items.length / LIMIT) === 0).slice(0, LIMIT);
  console.log(`reading ${items.length} acquisitions (March–November)`);

  const flags: string[] = [];
  type Px = { ndvi: Float32Array; ndmi: Float32Array; ndre: Float32Array };
  const pixels = new Map<string, Px>();
  const scenes = (
    await pool(items, 4, async (it, i) => {
      const date = String(it.properties.datetime).slice(0, 10);
      try {
        const scl = upsample(await readWindow(it.assets.scl.href, grid, 20), grid);
        let clear = 0;
        for (let p = 0; p < mask.length; p += 1) if (mask[p] && isClearPixel(scl[p])) clear += 1;
        const clearFraction = clear / fieldPixels;
        const base = {
          id: it.id,
          date,
          platform: String(it.properties.platform ?? ""),
          processingBaseline: String(it.properties["s2:processing_baseline"] ?? ""),
          tileCloudPct: round(Number(it.properties["eo:cloud_cover"]), 1),
          clearFraction: round(clearFraction, 3),
        };
        if (clearFraction < 0.3) {
          console.log(`  ${i + 1}/${items.length} ${date} clear ${(clearFraction * 100).toFixed(0)} % — skipped`);
          return base;
        }
        const [red, nir, nir08, swir16, re1] = await Promise.all([
          readWindow(it.assets.red.href, grid, 10),
          readWindow(it.assets.nir.href, grid, 10),
          readWindow(it.assets.nir08.href, grid, 20).then((a) => upsample(a, grid)),
          readWindow(it.assets.swir16.href, grid, 20).then((a) => upsample(a, grid)),
          readWindow(it.assets.rededge1.href, grid, 20).then((a) => upsample(a, grid)),
        ]);
        const s = Object.fromEntries(["red", "nir", "nir08", "swir16", "rededge1"].map((a) => [a, bandScaling(it, a)]));
        const decision = sentinel2Offset(it.properties, it.assets.red["raster:bands"]?.[0]);
        if (decision.basis === "already-applied") offsetLog.alreadyApplied += 1;
        else if (decision.basis === "metadata") offsetLog.metadata += 1;
        else offsetLog.baselineDefault += 1;
        if (decision.metadataDisagrees) offsetLog.metadataDisagreed += 1;
        const n = cols * rows;
        const px: Px = { ndvi: new Float32Array(n).fill(NaN), ndmi: new Float32Array(n).fill(NaN), ndre: new Float32Array(n).fill(NaN) };
        for (let p = 0; p < n; p += 1) {
          if (!isClearPixel(scl[p])) continue;
          const R = reflectance(red[p], s.red.scale, s.red.offset);
          const N = reflectance(nir[p], s.nir.scale, s.nir.offset);
          const N8 = reflectance(nir08[p], s.nir08.scale, s.nir08.offset);
          const S1 = reflectance(swir16[p], s.swir16.scale, s.swir16.offset);
          const E1 = reflectance(re1[p], s.rededge1.scale, s.rededge1.offset);
          px.ndvi[p] = ndvi(N, R);
          px.ndmi[p] = ndmi(N8, S1);
          px.ndre[p] = ndre(N8, E1);
        }
        pixels.set(it.id, px);
        const inField = (arr: Float32Array) => Array.from(arr).filter((_, p) => mask[p] === 1);
        const stat = (arr: Float32Array) => {
          const sm = summarize(inField(arr));
          return { n: sm.n, median: round(sm.median), p10: round(sm.p10), p90: round(sm.p90) };
        };
        const ndviStat = stat(px.ndvi);
        // Radiometry guard: clear pixels whose NDVI is undefined (non-positive reflectance)
        // mean the scaling is wrong or the scene is unusable; such scenes are not measured.
        const validFraction = ndviStat.n / Math.max(1, clear);
        if (validFraction < 0.98) {
          flags.push(`${it.id}: only ${(validFraction * 100).toFixed(1)} % of clear field pixels have positive red and NIR reflectance; excluded`);
          return { ...base, excluded: "radiometry" };
        }
        console.log(`  ${i + 1}/${items.length} ${date} clear ${(clearFraction * 100).toFixed(0)} % NDVI ${ndviStat.median}`);
        return { ...base, ndvi: ndviStat, ndmi: stat(px.ndmi), ndre: stat(px.ndre) };
      } catch (error) {
        console.warn(`  ${date} ${it.id} failed: ${(error as Error).message}`);
        return null;
      }
    })
  ).filter((s): s is NonNullable<typeof s> => s !== null);

  // Key-date maps: the clearest scene nearest mid-July of each year, so the
  // per-pixel view compares like with like across seasons.
  const usable = scenes.filter((s) => "ndvi" in s && (s.clearFraction ?? 0) >= 0.95);
  const years = [...new Set(usable.map((s) => s.date.slice(0, 4)))];
  const keyScenes = years
    .map((y) => {
      const target = Date.parse(`${y}-07-15`);
      return usable.filter((s) => s.date.startsWith(y)).sort((a, b) => Math.abs(Date.parse(a.date) - target) - Math.abs(Date.parse(b.date) - target))[0];
    })
    .filter(Boolean);
  // Maps are stored only inside the field's bounding box (+2 cells) to keep the file small.
  let mc0 = cols, mr0 = rows, mc1 = 0, mr1 = 0;
  for (let r = 0; r < rows; r += 1)
    for (let c = 0; c < cols; c += 1)
      if (mask[r * cols + c]) {
        mc0 = Math.min(mc0, c); mr0 = Math.min(mr0, r); mc1 = Math.max(mc1, c); mr1 = Math.max(mr1, r);
      }
  mc0 = Math.max(0, mc0 - 2); mr0 = Math.max(0, mr0 - 2); mc1 = Math.min(cols - 1, mc1 + 2); mr1 = Math.min(rows - 1, mr1 + 2);
  const mapWindow = { col: mc0, row: mr0, cols: mc1 - mc0 + 1, rows: mr1 - mr0 + 1 };
  const maps = keyScenes.map((s) => {
    const px = pixels.get(s.id)!;
    const enc = (arr: Float32Array) => {
      const out = new Uint8Array(mapWindow.cols * mapWindow.rows);
      for (let r = 0; r < mapWindow.rows; r += 1)
        for (let c = 0; c < mapWindow.cols; c += 1) {
          const p = (r + mapWindow.row) * cols + (c + mapWindow.col);
          out[r * mapWindow.cols + c] = mask[p] ? encodeIndex(arr[p]) : 0;
        }
      return b64(out);
    };
    return { id: s.id, date: s.date, ndvi: enc(px.ndvi), ndmi: enc(px.ndmi) };
  });

  // True-colour context image from the clearest recent mid-summer scene.
  const rgbScene = [...keyScenes].reverse()[0];
  let rgb: { id: string; date: string; data: string } | null = null;
  if (rgbScene) {
    const it = items.find((x) => x.id === rgbScene.id)!;
    const [r, g, b] = await Promise.all([readWindow(it.assets.red.href, grid, 10), readWindow(it.assets.green.href, grid, 10), readWindow(it.assets.blue.href, grid, 10)]);
    const refl = (arr: Uint16Array, a: string) => Array.from(arr, (dn) => reflectance(dn, bandScaling(it, a).scale, bandScaling(it, a).offset));
    const bands = [refl(r, "red"), refl(g, "green"), refl(b, "blue")];
    const all = bands.flat().filter(Number.isFinite).sort((a, b2) => a - b2);
    const lo = quantileSorted(all, 0.02);
    const hi = quantileSorted(all, 0.98);
    const out = new Uint8Array(cols * rows * 3);
    for (let p = 0; p < cols * rows; p += 1)
      for (let k = 0; k < 3; k += 1) {
        const v = bands[k][p];
        out[p * 3 + k] = Number.isFinite(v) ? Math.round(255 * Math.pow(Math.min(1, Math.max(0, (v - lo) / (hi - lo))), 1 / 1.6)) : 0;
      }
    rgb = { id: it.id, date: rgbScene.date, data: b64(out) };
  }

  // Terrain: AWS Terrain Tiles (Terrarium encoding; SRTM 1″ in this region) at zoom 12 (~28 m).
  // The public Copernicus GLO-30 release omits the N41 E045 tile.
  const Z = 12;
  const n = 2 ** Z;
  const tileX = (lon: number) => ((lon + 180) / 360) * n;
  const tileY = (lat: number) => ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const lons = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  const gx0 = Math.floor(tileX(Math.min(...lons)) * 256) - 4;
  const gx1 = Math.ceil(tileX(Math.max(...lons)) * 256) + 4;
  const gy0 = Math.floor(tileY(Math.max(...lats)) * 256) - 4;
  const gy1 = Math.ceil(tileY(Math.min(...lats)) * 256) + 4;
  const dCols = gx1 - gx0;
  const dRows = gy1 - gy0;
  const demVals = new Float64Array(dCols * dRows).fill(NaN);
  const terrariumUrl = (x: number, y: number) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`;
  for (let ty = Math.floor(gy0 / 256); ty <= Math.floor((gy1 - 1) / 256); ty += 1)
    for (let tx = Math.floor(gx0 / 256); tx <= Math.floor((gx1 - 1) / 256); tx += 1) {
      const png = decodePng(new Uint8Array(await (await fetchWithRetry(terrariumUrl(tx, ty), 4, { headers: UA })).arrayBuffer()));
      for (let py = 0; py < 256; py += 1)
        for (let px = 0; px < 256; px += 1) {
          const c = tx * 256 + px - gx0;
          const r = ty * 256 + py - gy0;
          if (c < 0 || r < 0 || c >= dCols || r >= dRows) continue;
          const o = (py * 256 + px) * 4;
          demVals[r * dCols + c] = png.data[o] * 256 + png.data[o + 1] + png.data[o + 2] / 256 - 32768;
        }
    }
  const pxLon = (c: number) => ((gx0 + c + 0.5) / (256 * n)) * 360 - 180;
  const pxLat = (r: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * (gy0 + r + 0.5)) / (256 * n)))) * 180) / Math.PI;
  // Web Mercator cells are square; their ground size shrinks with cos(latitude).
  const cellGround = ((2 * Math.PI * 6378137) / (256 * n)) * Math.cos((clat * Math.PI) / 180);
  const dx = cellGround;
  const dy = cellGround;
  const sa = hornSlopeAspect({ values: demVals, cols: dCols, rows: dRows, dx, dy });
  const demMask = new Uint8Array(dCols * dRows);
  for (let r = 0; r < dRows; r += 1) for (let c = 0; c < dCols; c += 1) demMask[r * dCols + c] = pointInRing(pxLon(c), pxLat(r), ring) ? 1 : 0;
  const inDem = (arr: ArrayLike<number>) => Array.from(arr).filter((_, p) => demMask[p] === 1);
  const elev = summarize(inDem(demVals));
  const slope = summarize(inDem(sa.slopeDeg));
  const slopePct = (deg: number) => Math.tan((deg * Math.PI) / 180) * 100;
  const aspectMean = circularMeanDeg(sa.aspectDeg, Array.from(demMask, (m, p) => m === 1 && sa.slopeDeg[p] > 1));
  const terrain = {
    source: "AWS Terrain Tiles (Terrarium), SRTM 1″ source in this region, zoom 12",
    cellM: round(cellGround, 1),
    cells: elev.n,
    elevationM: { min: round(Math.min(...inDem(demVals)), 1), median: round(elev.median, 1), max: round(Math.max(...inDem(demVals)), 1) },
    slopePct: { median: round(slopePct(slope.median), 1), p90: round(slopePct(slope.p90), 1), max: round(slopePct(Math.max(...inDem(sa.slopeDeg))), 1) },
    aspectDeg: round(aspectMean, 0),
    aspectLabel: compassLabel(aspectMean),
    grid: {
      cols: dCols,
      rows: dRows,
      zoom: Z,
      pixelOrigin: [gx0, gy0],
      slopePct: Array.from(sa.slopeDeg, (d, p) => (demMask[p] ? round(slopePct(d), 1) : null)),
    },
  };

  // Soil: SoilGrids 2.0 at the centroid, 0–30 cm.
  const sgUrl =
    `https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${clon.toFixed(5)}&lat=${clat.toFixed(5)}` +
    ["sand", "silt", "clay", "soc"].map((p) => `&property=${p}`).join("") +
    ["0-5cm", "5-15cm", "15-30cm"].map((d) => `&depth=${d}`).join("") +
    ["mean", "Q0.05", "Q0.95"].map((v) => `&value=${v}`).join("");
  const sg = (await (await fetchWithRetry(sgUrl, 4, { headers: UA })).json()) as {
    properties: { layers: Array<{ name: string; unit_measure: { d_factor: number; target_units: string; mapped_units: string }; depths: Array<{ label: string; values: Record<string, number | null> }> }> };
  };
  const weights: Record<string, number> = { "0-5cm": 5, "5-15cm": 10, "15-30cm": 15 };
  const layer = (name: string, value: string) => {
    const l = sg.properties.layers.find((x) => x.name === name)!;
    let sum = 0;
    let w = 0;
    for (const d of l.depths) {
      const v = d.values[value];
      if (v === null || v === undefined) continue;
      sum += (v / l.unit_measure.d_factor) * weights[d.label];
      w += weights[d.label];
    }
    return w ? sum / w : NaN;
  };
  // Mapped values ÷ d_factor give target units: sand/silt/clay in %, soc in g/kg (÷ 10 → %).
  const tex = (v: string) => ({ sand: layer("sand", v), silt: layer("silt", v), clay: layer("clay", v) });
  const mean = tex("mean");
  const cls = textureClass(mean);
  const socPct = layer("soc", "mean") / 10;
  const soil = {
    point: [round(clon, 5), round(clat, 5)],
    depth: "0–30 cm, thickness-weighted",
    texturePct: { sand: round(mean.sand, 1), silt: round(mean.silt, 1), clay: round(mean.clay, 1) },
    textureQ05: tex("Q0.05"),
    textureQ95: tex("Q0.95"),
    socPct: { mean: round(socPct, 2), q05: round(layer("soc", "Q0.05") / 10, 2), q95: round(layer("soc", "Q0.95") / 10, 2) },
    textureClass: cls,
    hydrologicSoilGroup: hydrologicSoilGroup(cls),
    kFactorSI: round(epicErodibility(mean, socPct), 4),
  };

  // Weather: NASA POWER (MERRA-2) daily, moved to the field elevation by a standard lapse rate.
  const powerUrl = (params: string, start: string, end: string, lon: number, lat: number) =>
    `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=${params}&community=AG&longitude=${lon.toFixed(4)}&latitude=${lat.toFixed(4)}&start=${start.replaceAll("-", "")}&end=${end.replaceAll("-", "")}&format=JSON`;
  const weatherEnd = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
  const pw = (await (await fetchWithRetry(powerUrl("T2M_MAX,T2M_MIN,PRECTOTCORR", START, weatherEnd, clon, clat), 4, { headers: UA })).json()) as {
    geometry: { coordinates: [number, number, number] };
    properties: { parameter: Record<string, Record<string, number>> };
  };
  const cellElevation = pw.geometry.coordinates[2];
  const siteElevation = elev.median;
  const lapse = (cellElevation - siteElevation) * STANDARD_LAPSE_C_PER_M;
  const dates = Object.keys(pw.properties.parameter.PRECTOTCORR).sort();
  const fill = (v: number) => (v === -999 ? NaN : v);
  const daily = dates.map((d) => {
    const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
    const tmax = fill(pw.properties.parameter.T2M_MAX[d]) + lapse;
    const tmin = fill(pw.properties.parameter.T2M_MIN[d]) + lapse;
    return { date: iso, precipMm: round(fill(pw.properties.parameter.PRECTOTCORR[d]), 2), et0Mm: round(hargreavesEt0(tmax, tmin, clat, dayOfYear(iso)), 2) };
  });

  // Representativeness check: reanalysis rain vs the Telavi GHCN-d gauge where both exist.
  const telaviUrl =
    "https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries&stations=GG000037553&startDate=1981-01-01&endDate=2015-07-27&dataTypes=PRCP&format=json&units=metric";
  const telavi = (await (await fetchWithRetry(telaviUrl, 3, { headers: UA })).json()) as Array<{ DATE: string; PRCP?: string }>;
  const pwHist = (await (await fetchWithRetry(powerUrl("PRECTOTCORR", "1981-01-01", "2015-07-27", 45.383, 41.933), 4, { headers: UA })).json()) as {
    properties: { parameter: { PRECTOTCORR: Record<string, number> } };
  };
  let gauge = 0;
  let reanalysis = 0;
  let paired = 0;
  let gaugeDry = 0;
  for (const row of telavi) {
    if (row.PRCP === undefined || row.PRCP === "") continue;
    const v = pwHist.properties.parameter.PRECTOTCORR[row.DATE.replaceAll("-", "")];
    if (v === undefined || v === -999) continue;
    gauge += Number(row.PRCP);
    reanalysis += v;
    paired += 1;
    if (Number(row.PRCP) === 0) gaugeDry += 1;
  }
  const rainCheck = {
    station: "GHCN-d GG000037553 Telavi (45.383 E, 41.933 N)",
    period: "1981-01-01 to 2015-07-27, days with a gauge value",
    pairedDays: paired,
    gaugeDryDays: gaugeDry,
    gaugeMmPerYear: round((gauge / paired) * 365.25, 0),
    reanalysisMmPerYear: round((reanalysis / paired) * 365.25, 0),
    ratio: round(reanalysis / gauge, 2),
  };
  console.log(`rain check: POWER/Telavi = ${rainCheck.ratio} over ${paired} days`);

  write(
    "kakheti-tsinandali.json",
    [
      { name: "OpenStreetMap way " + VINEYARD_WAY, url: `https://www.openstreetmap.org/way/${VINEYARD_WAY}`, license: "ODbL 1.0", attribution: "© OpenStreetMap contributors", evidence: "reported" },
      {
        name: "Copernicus Sentinel-2 L2A via Element 84 Earth Search",
        url: "https://earth-search.aws.element84.com/v1",
        query: `collection sentinel-2-l2a, ${S2_TILE}, ${START}/${END}, eo:cloud_cover < 60, March–November`,
        license: "Copernicus Sentinel data terms (free, full and open)",
        attribution: `Contains modified Copernicus Sentinel data ${START.slice(0, 4)}–${END.slice(0, 4)}`,
        evidence: "measured",
      },
      {
        name: "AWS Terrain Tiles (Terrarium), SRTM-derived",
        url: "https://registry.opendata.aws/terrain-tiles/",
        query: terrariumUrl(Math.floor(gx0 / 256), Math.floor(gy0 / 256)),
        license: "SRTM: public domain (NASA/USGS); tiles by Mapzen on the AWS Open Data Registry",
        attribution: "Elevation: Mapzen Terrain Tiles; SRTM (NASA, USGS)",
        evidence: "reference",
      },
      { name: "SoilGrids 2.0 (ISRIC)", url: "https://rest.isric.org/soilgrids/v2.0/docs", query: sgUrl, license: "CC BY 4.0", attribution: "ISRIC — World Soil Information, SoilGrids 2.0", evidence: "reference" },
      {
        name: "NASA POWER daily (MERRA-2)",
        url: "https://power.larc.nasa.gov/",
        query: powerUrl("T2M_MAX,T2M_MIN,PRECTOTCORR", START, weatherEnd, clon, clat),
        license: "NASA open data",
        attribution: "NASA Langley Research Center POWER Project, funded through the NASA Earth Science / Applied Science Program",
        evidence: "reference",
      },
      { name: "NOAA NCEI GHCN-daily, Telavi", url: "https://www.ncei.noaa.gov/access/services/data/v1", query: telaviUrl, license: "U.S. Government work", attribution: "NOAA NCEI", evidence: "measured" },
    ],
    [
      "Field boundary: OSM landuse=vineyard polygon, projected to UTM 38N with the tested Krüger series.",
      "Pixels: 10 m grid aligned to the Sentinel-2 tile; 20 m bands (B05, B8A, B11, SCL) by nearest neighbour, so NDMI and NDRE are 20 m products shown on 10 m cells.",
      "Reflectance = DN × scale + offset. Offset −0.1 for processing baseline ≥ 04.00 unless Earth Search reports earthsearch:boa_offset_applied = true, in which case the pixels are already shifted and the raster:bands offset (still −0.1) is NOT applied again (see data.offsets).",
      "Radiometry guard: a scene is excluded if fewer than 98 % of its clear field pixels have positive red and NIR reflectance.",
      "Clear pixels: scene classification 4 (vegetation) or 5 (not vegetated). Scenes under 30 % clear field pixels are listed but not measured.",
      "Field statistics: median and 10th/90th percentiles over clear field pixels.",
      "Maps: per year, the ≥ 95 %-clear scene nearest 15 July, quantised to 254 levels over −0.2…1.0.",
      "Terrain: Horn (1981) slope and aspect on zoom-12 Terrarium cells (~28 m ground); field cells by centre-in-polygon. The public Copernicus GLO-30 release omits this 1° tile.",
      "Soil: SoilGrids 0–5, 5–15 and 15–30 cm, thickness-weighted; texture class by the USDA triangle; HSG by HYSOGs250m rules.",
      `Weather: POWER cell elevation ${round(cellElevation, 0)} m vs field median ${round(siteElevation, 0)} m; temperatures shifted by ${round(lapse, 2)} °C (standard lapse rate 6.5 °C/km); ET0 by Hargreaves (FAO-56 eq. 52).`,
    ],
    [
      "The OSM polygon is volunteer-mapped; its boundary and current land use have not been checked on the ground. The operator was not identified or contacted.",
      "A 10 m pixel mixes vine rows, inter-row soil and cover crop; values describe the whole field surface, not vines alone.",
      "MERRA-2 is a ~50 km reanalysis cell that includes mountains; its rain differs from the valley gauge (see rainCheck). ET0 by Hargreaves is less accurate than Penman–Monteith.",
      "SoilGrids is a 250 m machine-learning prediction, not a survey of this field; the 5–95 % range is wide.",
      "SRTM (2000) is a surface model at ~30 m, smoothed by resampling; slopes on short steep sections are underestimated.",
    ],
    {
      site: {
        name: "Vineyard near Tsinandali, Kakheti, Georgia",
        osmWay: VINEYARD_WAY,
        osmTags: site.tags,
        areaHa: round(areaHa, 2),
        centroid: [round(clon, 5), round(clat, 5)],
        ring,
      },
      grid: { epsg: S2_EPSG, x0, y0, cellM: 10, cols, rows, mask: b64(mask), mapWindow },
      scenes,
      maps,
      rgb,
      terrain,
      soil,
      weather: {
        source: "NASA POWER MERRA-2",
        cellElevationM: round(cellElevation, 0),
        siteElevationM: round(siteElevation, 0),
        lapseShiftC: round(lapse, 2),
        start: daily[0]?.date,
        precipMm: daily.map((d) => d.precipMm),
        et0Mm: daily.map((d) => d.et0Mm),
        rainCheck,
      },
      offsets: offsetLog,
      flags,
    }
  );
}

// ---------------------------------------------------------------- parking lot

const LOT_WAY = 546943598;

async function parking() {
  const tm = utmFromEpsg(32618);
  const lot = await osmWay(LOT_WAY);
  const areaM2 = ringAreaM2(lot.ring, tm);
  console.log(`parking: OSM way ${LOT_WAY}, ${areaM2.toFixed(0)} m², ${lot.tags.name}`);
  const rainUrl =
    "https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries&stations=USW00094728&startDate=2015-01-01&endDate=2024-12-31&dataTypes=PRCP&format=json&units=metric";
  const rows = (await (await fetchWithRetry(rainUrl, 3, { headers: UA })).json()) as Array<{ DATE: string; PRCP?: string }>;
  const byDate = new Map(rows.map((r) => [r.DATE, r.PRCP === undefined || r.PRCP === "" ? null : Number(r.PRCP)]));
  const daily: Array<number | null> = [];
  for (let t = Date.parse("2015-01-01T00:00:00Z"); t <= Date.parse("2024-12-31T00:00:00Z"); t += 86400000) daily.push(byDate.get(new Date(t).toISOString().slice(0, 10)) ?? null);
  const missing = daily.filter((v) => v === null).length;
  console.log(`rain: ${daily.length} days, ${missing} missing`);
  write(
    "flushing-parking-field.json",
    [
      { name: `OpenStreetMap way ${LOT_WAY}`, url: `https://www.openstreetmap.org/way/${LOT_WAY}`, license: "ODbL 1.0", attribution: "© OpenStreetMap contributors", evidence: "reported" },
      { name: "NOAA NCEI GHCN-daily, Central Park (USW00094728)", url: "https://www.ncei.noaa.gov/access/services/data/v1", query: rainUrl, license: "U.S. Government work", attribution: "NOAA NCEI", evidence: "measured" },
    ],
    ["Lot outline: OSM amenity=parking polygon; area on UTM 18N.", "Rain: daily totals 2015–2024 at Central Park, about 11 km from the lot; missing days left as null."],
    [
      "The OSM outline and tags (operator, capacity, surface) are volunteer-mapped and were not checked on site.",
      "Central Park is about 11 km away; rain at the lot differs storm by storm.",
      "Whether the lot drains to a combined sewer, and the soils beneath it, were not established.",
    ],
    { site: { name: lot.tags.name ?? "Municipal parking field", osmWay: LOT_WAY, osmTags: lot.tags, areaM2: round(areaM2, 0), centroid: centroid(lot.ring).map((v) => round(v, 6)), ring: lot.ring }, rain: { start: "2015-01-01", station: "USW00094728", dailyMm: daily } }
  );
}

if (want("parking")) await parking();
if (want("vineyard")) await vineyard();
