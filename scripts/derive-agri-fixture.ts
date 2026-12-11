/**
 * Derive the agriculture experiments' frozen series from the vineyard
 * demonstration fixture. No network access.
 *
 *   npm run demos:derive
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { AGRI_SERIES_PATH, deriveAgriSeries, VINEYARD_DEMO_FIXTURE_PATH } from "@/lib/validation/agri-fixture";

const ROOT = resolve(import.meta.dirname ?? __dirname, "..");
const demo = JSON.parse(readFileSync(resolve(ROOT, VINEYARD_DEMO_FIXTURE_PATH), "utf8"));
const out = resolve(ROOT, "experiments/data", AGRI_SERIES_PATH);
mkdirSync(dirname(out), { recursive: true });
const fixture = deriveAgriSeries(demo);
writeFileSync(out, `${JSON.stringify(fixture)}\n`);
console.log(`Wrote ${out} (${fixture.data.scenes.length} scenes, ${fixture.provenance.contentHash})`);
