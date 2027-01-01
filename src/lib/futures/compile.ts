/**
 * Frozen public records → the files the urban futures lab loads. Pure: the
 * same inputs always give the same bytes, which `npm run futures:check`
 * proves on every pull request.
 */
import { bboxOfPoints, geometryAreaM2, simplifyLine, simplifyRing } from "@/lib/urban-substrate/geometry";
import { toLocal, type XY } from "@/lib/urban-substrate/projection";
import { contentHash } from "@/lib/urban-substrate/sha256";
import type { LocalTile, Position, SourceRecord } from "@/lib/urban-substrate/types";
import { bboxToLocal } from "@/lib/urban-substrate/tile-id";
import type { EnergySummary, RampSummary } from "./aggregate";
import { mainPart, maskArea, maskSampler, pointInRings, ringsToLocal, type MaskGrid } from "./geo";
import { FUTURES_PLACE } from "./place";
import { SANDY_PEAK_FT } from "./model";
import type { FuturesBaseline, FuturesFixture, FuturesScene, FuturesStation, SourceNote } from "./types";

const FT = 0.3048;
/** A five-minute walk at 1.33 m/s. The same distance DCP and MTA studies often use. */
export const WALK_M = 400;

export interface CompileInput {
  tiles: LocalTile[];
  manifest: {
    label: string;
    hash: string;
    bounds: [number, number, number, number];
    sources: SourceRecord[];
  };
  shorelineRings: Position[][];
  boundary: FuturesFixture<{ nta: string; name: string; areaFt2: number; geometry: { type: string; coordinates: unknown } }>;
  energy: FuturesFixture<EnergySummary>;
  ramps: FuturesFixture<RampSummary>;
  sidewalks: FuturesFixture<{ areaM2: number; cellM: number }>;
  greenInfrastructure: FuturesFixture<Record<string, number>>;
  canopy: FuturesFixture<{ surveyYear: number; canopyPct: number }>;
  stations: FuturesFixture<Array<{ complexId: string; name: string; routes: string; ada: number; lat: number; lon: number }>>;
  sandyZone: FuturesFixture<MaskGrid>;
}

const round = (value: number, decimals = 0) => {
  const f = [1, 10, 100, 1000][decimals];
  const out = Math.round(value * f) / f;
  return out === 0 ? 0 : out;
};

/* ------------------------------------------------------ walking distances */

export interface WalkGraph {
  ids: string[];
  at: XY[];
  neighbours: Array<Array<[number, number]>>;
}

export function walkGraph(tiles: LocalTile[]): WalkGraph {
  const index = new Map<string, number>();
  const ids: string[] = [];
  const at: XY[] = [];
  for (const tile of tiles) {
    for (const node of tile.layers.streetGraph.nodes) {
      if (index.has(node.id)) continue;
      index.set(node.id, ids.length);
      ids.push(node.id);
      at.push(toLocal(node.position[0], node.position[1]));
    }
  }
  const neighbours: WalkGraph["neighbours"] = ids.map(() => []);
  for (const tile of tiles) {
    const allowed = new Set(tile.layers.pedestrianGraph.edgeIds);
    for (const edge of tile.layers.streetGraph.edges) {
      const a = index.get(edge.from);
      const b = index.get(edge.to);
      if (!allowed.has(edge.id) || a === undefined || b === undefined) continue;
      neighbours[a].push([b, edge.lengthM]);
      neighbours[b].push([a, edge.lengthM]);
    }
  }
  return { ids, at, neighbours };
}

/** Nodes within `limit` metres of a point on foot, entering the graph at its nearest node. */
export function reachable(graph: WalkGraph, from: XY, limit: number): Set<number> {
  let start = -1;
  let best = Infinity;
  graph.at.forEach(([x, y], i) => {
    if (graph.neighbours[i].length === 0) return;
    const d = Math.hypot(x - from[0], y - from[1]);
    if (d < best) {
      best = d;
      start = i;
    }
  });
  const done = new Map<number, number>();
  if (start < 0) return new Set();
  const open = new Map<number, number>([[start, best]]);
  while (open.size) {
    let node = -1;
    let distance = Infinity;
    for (const [i, d] of open) if (d < distance || (d === distance && i < node)) [node, distance] = [i, d];
    open.delete(node);
    if (distance > limit) break;
    done.set(node, distance);
    for (const [next, length] of graph.neighbours[node]) {
      if (done.has(next)) continue;
      const d = distance + length;
      if (d < (open.get(next) ?? Infinity)) open.set(next, d);
    }
  }
  return new Set(done.keys());
}

/* ------------------------------------------------------------------ parts */

/** A fixed shuffle: shapes ordered by the hash of their own coordinates, so no one chose which comes first. */
function shuffleRanks(keys: string[]): number[] {
  const order = keys.map((key, i) => [contentHash(key), i] as const).sort(([a, i], [b, j]) => (a < b ? -1 : a > b ? 1 : i - j));
  const ranks = new Array<number>(keys.length);
  order.forEach(([, i], rank) => (ranks[i] = rank));
  return ranks;
}

export function note(fixture: FuturesFixture<unknown>): SourceNote {
  const p = fixture.provenance;
  return { id: p.sourceId, title: p.source, provider: p.provider, url: p.url, retrieved: p.retrievedAt.slice(0, 10), evidence: p.evidence, records: p.recordsRead, method: p.method, caveats: p.caveats, contentHash: p.contentHash };
}

/** Inverse-distance ground height from the nearest buildings' recorded ground. */
function groundField(points: Array<{ at: XY; groundM: number }>, centre: XY, radiusM: number, cellM: number): FuturesScene["ground"] {
  const size = Math.ceil((2 * radiusM) / cellM) + 1;
  const bucketM = 100;
  const buckets = new Map<string, typeof points>();
  for (const p of points) {
    const key = `${Math.floor(p.at[0] / bucketM)},${Math.floor(p.at[1] / bucketM)}`;
    buckets.set(key, [...(buckets.get(key) ?? []), p]);
  }
  const decimetres: number[] = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const x = centre[0] - radiusM + c * cellM;
      const y = centre[1] + radiusM - r * cellM;
      const bx = Math.floor(x / bucketM);
      const by = Math.floor(y / bucketM);
      let near: Array<[number, number]> = [];
      for (let ring = 1; ring <= 20 && near.length < 6; ring += 1) {
        near = [];
        for (let i = -ring; i <= ring; i += 1) for (let j = -ring; j <= ring; j += 1) for (const p of buckets.get(`${bx + i},${by + j}`) ?? []) near.push([(p.at[0] - x) ** 2 + (p.at[1] - y) ** 2, p.groundM]);
      }
      near.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let weight = 0;
      let sum = 0;
      for (const [d2, h] of near.slice(0, 8)) {
        const w = 1 / (d2 + 100);
        weight += w;
        sum += w * h;
      }
      decimetres.push(weight ? Math.round((10 * sum) / weight) : 0);
    }
  }
  return { cellM, size, decimetres };
}

/** Runs of the boundary whose outward side is water. */
function waterfrontOf(ring: XY[], isLand: (p: XY) => boolean): XY[][] {
  const stepM = 10;
  const runs: XY[][] = [];
  let run: XY[] = [];
  for (let i = 1; i < ring.length; i += 1) {
    const [a, b] = [ring[i - 1], ring[i]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length === 0) continue;
    const n: XY = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
    for (let d = 0; d < length; d += stepM) {
      const p: XY = [a[0] + ((b[0] - a[0]) * d) / length, a[1] + ((b[1] - a[1]) * d) / length];
      const sides = [-25, 25].map((s) => isLand([p[0] + n[0] * s, p[1] + n[1] * s]));
      if (sides[0] !== sides[1] || (!sides[0] && !sides[1])) run.push(p);
      else if (run.length) {
        runs.push(run);
        run = [];
      }
    }
  }
  if (run.length) runs.push(run);
  return runs.filter((r) => r.length * stepM >= 80).map((r) => simplifyLine(r, 4));
}

/* ---------------------------------------------------------------- compile */

export interface CompiledFutures {
  baseline: FuturesBaseline;
  scene: FuturesScene;
}

export function compileFutures(input: CompileInput): CompiledFutures {
  const { tiles, manifest } = input;
  const { rings, keptShare } = mainPart(input.boundary.data.geometry);
  const inside = ([lon, lat]: Position) => pointInRings(toLocal(lon, lat), rings);
  const shore = input.shorelineRings.map((ring) => ring.map(([lon, lat]) => toLocal(lon, lat)));
  const [cx0, cy0, cx1, cy1] = bboxToLocal(manifest.bounds);
  const landAreaM2 = input.boundary.data.areaFt2 * FT * FT * keptShare;
  const box: XY[] = [[cx0, cy0], [cx1, cy0], [cx1, cy1], [cx0, cy1], [cx0, cy0]];
  const coveredPct = round((100 * maskArea([[box]], rings, 2)) / maskArea([rings], rings, 2), 1);

  const allBuildings = tiles.flatMap((t) => t.layers.buildings);
  const buildings = allBuildings.filter((b) => inside(b.centroid));
  const grounds = buildings.flatMap((b) => (b.groundElevationM === null ? [] : [Math.round(b.groundElevationM / FT)]));
  const startFt = Math.min(...grounds);
  const counts = new Array<number>(Math.max(...grounds) - startFt + 1).fill(0);
  for (const g of grounds) counts[g - startFt] += 1;

  const streets = tiles.flatMap((t) => t.layers.streets).filter((s) => s.physical);
  const middle = (line: Position[]) => line[Math.floor(line.length / 2)];
  const local = streets.filter((s) => s.roadClass === "street" && !s.pedestrianExcluded && inside(middle(s.geometry.coordinates as Position[])));
  const trees = tiles.flatMap((t) => t.layers.vegetation.trees).filter((t) => t.status === "Alive" && inside(t.position));
  const parks = tiles.flatMap((t) => t.layers.vegetation.parkProperties);

  /* stations, and the order that reaches the most new corners first */
  const graph = walkGraph(tiles);
  const nodeAt = new Map(graph.ids.map((id, i) => [id, i]));
  const corners = tiles
    .flatMap((t) => t.layers.streetGraph.nodes)
    .filter((n) => n.kind === "intersection" && inside(n.position) && graph.neighbours[nodeAt.get(n.id)!].length > 0)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const cornerIndex = corners.map((n) => nodeAt.get(n.id)!);
  const reach = (s: { lon: number; lat: number }) => {
    const nodes = reachable(graph, toLocal(s.lon, s.lat), WALK_M);
    return new Set(cornerIndex.flatMap((node, i) => (nodes.has(node) ? [i] : [])));
  };
  const all = input.stations.data.map((s) => ({ ...s, reach: reach(s) }));
  const nearBoundary = (s: { lon: number; lat: number }) => {
    const [x, y] = toLocal(s.lon, s.lat);
    return pointInRings([x, y], rings) || rings.some((ring) => ring.some((p, i) => i > 0 && distanceToSegment([x, y], ring[i - 1], p) <= 60));
  };
  const servedAt = new Array<number>(corners.length).fill(-1);
  const serve = (set: Set<number>, k: number) => set.forEach((i) => servedAt[i] < 0 && (servedAt[i] = k));
  for (const s of all) if (s.ada === 1) serve(s.reach, 0);
  const waiting = all.filter((s) => s.ada !== 1 && nearBoundary(s));
  const ordered: typeof all = [];
  while (waiting.length) {
    const gain = (s: (typeof all)[number]) => [...s.reach].filter((i) => servedAt[i] < 0).length;
    waiting.sort((a, b) => gain(b) - gain(a) || (a.name < b.name ? -1 : a.name > b.name ? 1 : a.routes < b.routes ? -1 : 1));
    const next = waiting.shift()!;
    ordered.push(next);
    serve(next.reach, ordered.length);
  }
  const cornersWithin400 = Array.from({ length: ordered.length + 1 }, (_, k) => servedAt.filter((s) => s >= 0 && s <= k).length);
  const shown: FuturesStation[] = all
    .filter((s) => nearBoundary(s))
    .map((s) => ({ name: s.name, routes: s.routes, lat: s.lat, lon: s.lon, stepFree: s.ada === 1, order: s.ada === 1 ? null : ordered.indexOf(s) + 1 }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.name < b.name ? -1 : a.name > b.name ? 1 : a.routes < b.routes ? -1 : 1));

  /* the flood rule against the mapped 2012 zone */
  const flooded = maskSampler(input.sandyZone.data);
  const check = { levelFt: SANDY_PEAK_FT, both: 0, modelOnly: 0, recordOnly: 0, neither: 0 };
  for (const b of buildings) {
    if (b.groundElevationM === null) continue;
    const model = Math.round(b.groundElevationM / FT) < SANDY_PEAK_FT;
    const record = flooded(toLocal(b.centroid[0], b.centroid[1]));
    check[model ? (record ? "both" : "modelOnly") : record ? "recordOnly" : "neither"] += 1;
  }

  const used = new Set(["nyc-building-footprints", "nyc-street-centerline", "nyc-street-tree-census-2015", "nyc-parks-properties", "nyc-borough-boundaries-shoreline", "nyc-mappluto"]);
  const sources: SourceNote[] = [
    ...[input.boundary, input.energy, input.ramps, input.sidewalks, input.greenInfrastructure, input.canopy, input.stations, input.sandyZone].map((f) => note(f as FuturesFixture<unknown>)),
    ...manifest.sources.filter((s) => used.has(s.sourceId)).map((s) => ({ id: s.sourceId, title: s.title, provider: s.provider, url: s.url, retrieved: s.retrievedAt.slice(0, 10), evidence: s.evidence, records: s.recordCount, method: s.method, caveats: s.caveats, contentHash: s.contentHash })),
  ];
  const baselineBody: Omit<FuturesBaseline, "hash"> = {
    schemaVersion: "futures/1",
    place: { nta: FUTURES_PLACE.nta, name: FUTURES_PLACE.name, landAreaM2: round(landAreaM2), substrateLabel: manifest.label, substrateManifestHash: manifest.hash, coveredPct },
    buildings: { count: buildings.length, withGround: grounds.length, roofAreaM2: round(buildings.reduce((s, b) => s + b.roofPlanAreaM2, 0)), groundFt: { startFt, counts } },
    streets: {
      areaM2: round(maskArea(local.flatMap((s) => (s.surface ? [ringsToLocal(s.surface)] : [])), rings, 1)),
      curbLaneM: round(local.reduce((s, x) => s + x.lengthM * (x.parkingLanes ?? 0), 0)),
      curbLaneUnknownSegments: local.filter((s) => s.parkingLanes === null).length,
      sidewalkM2: input.sidewalks.data.areaM2,
    },
    green: {
      parkM2: round(maskArea(parks.map((p) => ringsToLocal(p.geometry)), rings, 1)),
      streetTrees: trees.length,
      canopyPct: input.canopy.data.canopyPct,
      canopySurveyYear: input.canopy.data.surveyYear,
      trackedAssets: Object.values(input.greenInfrastructure.data).reduce((a, b) => a + b, 0),
    },
    access: { corners: corners.length, cornersWithin400, stations: shown, ramps: input.ramps.data },
    energy: input.energy.data,
    sandyCheck: check,
    sources,
  };

  /* scene */
  const [bx0, by0, bx1, by1] = bboxOfPoints(rings.flat());
  const centre: XY = [round((bx0 + bx1) / 2), round((by0 + by1) / 2)];
  const radiusM = Math.ceil((Math.max(...rings.flat().map(([x, y]) => Math.hypot(x - centre[0], y - centre[1]))) + 90) / 10) * 10;
  const unitM = 0.5;
  const q = (v: number) => round(v / unitM);
  const flat = (line: XY[]): number[] => {
    const out: number[] = [];
    for (const [x, y] of line) {
      const px = q(x - centre[0]);
      const py = q(y - centre[1]);
      if (out.length >= 2 && out[out.length - 2] === px && out[out.length - 1] === py) continue;
      out.push(px, py);
    }
    return out;
  };
  const onPlate = ([x, y]: XY, margin = 0) => Math.hypot(x - centre[0], y - centre[1]) < radiusM - margin;

  const solids = allBuildings
    .map((b) => {
      const polygons = (b.footprint.type === "MultiPolygon" ? b.footprint.coordinates : [b.footprint.coordinates]) as Position[][][];
      const outer = polygons.map((p) => p[0]).sort((a, c) => geometryAreaM2({ type: "Polygon", coordinates: [c] }) - geometryAreaM2({ type: "Polygon", coordinates: [a] }))[0];
      return { b, ring: simplifyRing(outer.map(([lon, lat]) => toLocal(lon, lat)), 1), at: toLocal(b.centroid[0], b.centroid[1]) };
    })
    .filter((s) => s.b.roofHeightM !== null && s.b.groundElevationM !== null && s.b.roofHeightM! > 2 && onPlate(s.at, 25))
    .flatMap((s) => {
      const ring = s.ring ? flat(s.ring) : [];
      return ring.length >= 8 ? [{ ...s, ring }] : [];
    });
  const solidRanks = shuffleRanks(solids.map((s) => s.ring.join(",")));
  const lines = streets
    .map((s) => ({ s, line: (s.geometry.coordinates as Position[]).map(([lon, lat]) => toLocal(lon, lat)) }))
    .filter(({ s, line }) => ["street", "highway", "ramp", "path", "bridge"].includes(s.roadClass) && line.every((p) => onPlate(p, 5)))
    .map(({ s, line }) => ({ s, line: flat(simplifyLine(line, 1)) }))
    .filter(({ line }) => line.length >= 4);
  const lineRanks = shuffleRanks(lines.map(({ line }) => line.join(",")));
  const localIds = new Set(local.map((s) => s.id));
  const isLand = (p: XY) => pointInRings(p, shore);
  const ringsOut = (list: XY[][], tolerance: number) => list.flatMap((ring) => {
    const simple = simplifyRing(ring, tolerance);
    return simple ? [flat(simple)] : [];
  });
  const sceneBody: Omit<FuturesScene, "hash"> = {
    schemaVersion: "futures-scene/1",
    unitM,
    radiusM,
    ground: groundField(
      allBuildings.flatMap((b) => (b.groundElevationM === null ? [] : [{ at: toLocal(b.centroid[0], b.centroid[1]), groundM: b.groundElevationM }])),
      centre, radiusM, 20,
    ),
    land: ringsOut(shore, 2),
    boundary: ringsOut(rings, 2),
    waterfront: rings.flatMap((ring) => waterfrontOf(ring, isLand)).map(flat),
    parks: parks
      .flatMap((p) => ringsToLocal(p.geometry).slice(0, 1))
      .filter((ring) => ring.every((p) => onPlate(p)))
      .flatMap((ring) => ringsOut([ring], 1.5)),
    buildings: solids.map((s, i) => [
      (inside(s.b.centroid) ? 1 : 0) + (s.b.lot?.landUse === "5" ? 2 : 0),
      Math.round(s.b.groundElevationM! / FT), Math.round(s.b.roofHeightM!), solidRanks[i], s.ring,
    ]),
    streets: lines.map(({ s, line }, i) => [localIds.has(s.id) ? 1 : 0, round(s.widthM ?? 6), localIds.has(s.id) ? (s.parkingLanes ?? 0) : 0, lineRanks[i], line]),
    trees: trees.flatMap((t) => flat([toLocal(t.position[0], t.position[1])])),
    corners: corners.flatMap((n, i) => [...flat([toLocal(n.position[0], n.position[1])]), servedAt[i]]),
    stations: shown.map((s) => {
      const [x, y] = flat([toLocal(s.lon, s.lat)]);
      return { name: s.name, routes: s.routes, x, y, order: s.order };
    }),
  };
  return {
    baseline: { ...baselineBody, hash: contentHash(baselineBody) },
    scene: { ...sceneBody, hash: contentHash(sceneBody) },
  };
}

function distanceToSegment([x, y]: XY, [ax, ay]: XY, [bx, by]: XY): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
