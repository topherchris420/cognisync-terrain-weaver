/**
 * Compile the urban futures lab's files from frozen public records, or check
 * that the published files are exactly what the frozen records compile to.
 *
 *   npm run futures:compile     # write public/data/futures/
 *   npm run futures:check       # fail if any published byte differs (run by `npm run validate`)
 *
 * No network access: sources are experiments/data/futures/ and the published
 * urban substrate, whose tiles are verified against its manifest first.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { compileFutures, note } from "@/lib/futures/compile";
import { analyse, type PatternsFile, type SeriesId } from "@/lib/futures/patterns";
import { FUTURES_PLACE } from "@/lib/futures/place";
import { computeManifestHash, hashTileText } from "@/lib/urban-substrate/manifest";
import { NYC_LOWER_MANHATTAN_SOURCES } from "@/lib/urban-substrate/regions";
import type { LocalTile, Position, UrbanSubstrateManifest } from "@/lib/urban-substrate/types";
import { contentHash } from "@/lib/urban-substrate/sha256";
import type { FuturesFixture } from "@/lib/futures/types";
import { directoryReader, fixtureLoader } from "./lib/substrate-store";

const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const DATA = resolve(ROOT, "experiments/data");
const OUT = resolve(ROOT, "public/data/futures");
const mode = process.argv[2] ?? "compile";
if (mode !== "compile" && mode !== "check") {
  console.error("Usage: vite-node scripts/futures.ts compile|check");
  process.exit(2);
}

function fixture<T>(name: string): FuturesFixture<T> {
  const body = JSON.parse(readFileSync(resolve(DATA, "futures", `${name}.json`), "utf8")) as FuturesFixture<T>;
  if (contentHash(body.data) !== body.provenance.contentHash) throw new Error(`experiments/data/futures/${name}.json was edited after it was frozen: its contents no longer match its hash.`);
  return body;
}

const reader = directoryReader(resolve(ROOT, "public/substrate", FUTURES_PLACE.substrateLabel));
const manifest = JSON.parse(reader.manifest() ?? "null") as UrbanSubstrateManifest | null;
if (!manifest || computeManifestHash(manifest) !== manifest.hashes.manifest) throw new Error("The urban substrate is missing or does not match its manifest.");
const tiles = Object.keys(manifest.tiles)
  .filter((id) => id.startsWith("nyc/512/"))
  .sort()
  .map((id) => {
    const text = reader.tile(id);
    if (text === null || hashTileText(text) !== manifest.hashes.tiles[id]) throw new Error(`Substrate tile ${id} is missing or altered.`);
    return JSON.parse(text) as LocalTile;
  });

const compiled = compileFutures({
  tiles,
  manifest: { label: FUTURES_PLACE.substrateLabel, hash: manifest.hashes.manifest, bounds: manifest.bounds, sources: manifest.sources },
  shorelineRings: fixtureLoader(DATA)<Array<{ rings: Position[][] }>>(`${NYC_LOWER_MANHATTAN_SOURCES}/shoreline.json`).data.flatMap((b) => b.rings),
  boundary: fixture("boundary"),
  energy: fixture("energy"),
  ramps: fixture("ramps"),
  sidewalks: fixture("sidewalks"),
  greenInfrastructure: fixture("green-infrastructure"),
  canopy: fixture("canopy"),
  stations: fixture("stations"),
  sandyZone: fixture("sandy-zone"),
});

const seriesFixture = fixture<{ start: string; days: number; complaints: number[]; rainIn: Array<number | null>; highTideFt: Array<number | null> }>("series");
const daily = seriesFixture.data;
const whole = (values: Array<number | null>, name: string) => {
  if (values.some((v) => v === null)) throw new Error(`The ${name} record has gaps; decide how to treat them before compiling.`);
  return values as number[];
};
const series: Record<SeriesId, number[]> = { complaints: daily.complaints, rain: whole(daily.rainIn, "rain"), tide: whole(daily.highTideFt, "tide") };
const patternsBody: Omit<PatternsFile, "hash"> = { schemaVersion: "futures-patterns/1", start: daily.start, days: daily.days, source: note(seriesFixture), series, ...analyse(daily.start, series) };
const patterns: PatternsFile = { ...patternsBody, hash: contentHash(patternsBody) };

const expected: Record<string, string> = {
  "patterns.json": `${JSON.stringify(patterns)}\n`,
  "baseline.json": `${JSON.stringify(compiled.baseline, null, 1)}\n`,
  "scene.json": `${JSON.stringify(compiled.scene)}\n`,
};

const kb = (text: string) => `${Math.round(Buffer.byteLength(text) / 1024)} kB`;
if (mode === "compile") {
  mkdirSync(OUT, { recursive: true });
  for (const [name, text] of Object.entries(expected)) {
    writeFileSync(resolve(OUT, name), text);
    console.log(`wrote public/data/futures/${name} (${kb(text)})`);
  }
} else {
  const found = new Set(readdirSync(OUT));
  const problems = [
    ...Object.entries(expected).flatMap(([name, text]) => (!found.has(name) ? [`missing ${name}`] : readFileSync(resolve(OUT, name), "utf8") !== text ? [`${name} differs from what the frozen records compile to`] : [])),
    ...[...found].filter((name) => !(name in expected)).map((name) => `${name} is published but nothing compiles to it`),
  ];
  if (problems.length) {
    console.error(`✗ futures: ${problems.join("; ")}. Run npm run futures:compile.`);
    process.exit(1);
  }
  console.log(`✓ futures: ${Object.keys(expected).length} files reproduce exactly from frozen records (baseline ${compiled.baseline.hash.slice(0, 19)}…).`);
}
