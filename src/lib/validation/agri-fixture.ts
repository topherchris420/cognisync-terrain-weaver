/**
 * The agriculture experiments read a frozen series derived from the vineyard
 * demonstration fixture, in the harness's own fixture shape. Deriving it (not
 * fetching it again) keeps the demonstration and the experiments on exactly
 * the same observations; a test checks the committed copy still matches.
 */
import { stableHash } from "@/lib/counterfactual/hashing";
import type { Fixture as DemoFixture, VineyardData, VineyardScene } from "@/lib/agri/fixtures";
import type { Fixture } from "./experiment";

export const AGRI_SERIES_PATH = "agri/kakheti-series.json";
export const VINEYARD_DEMO_FIXTURE_PATH = "public/data/demos/kakheti-tsinandali.json";

export interface AgriSeriesData {
  site: { name: string; osmWay: number; areaHa: number; centroid: [number, number] };
  /** Every scene read, including those set aside by the radiometry check. */
  scenes: VineyardScene[];
  weather: VineyardData["weather"];
  soil: { textureClass: string; hydrologicSoilGroup: VineyardData["soil"]["hydrologicSoilGroup"] };
  offsets: VineyardData["offsets"];
  derivedFrom: { path: string; contentHash: string };
}

export function deriveAgriSeries(demo: DemoFixture<VineyardData>): Fixture<AgriSeriesData> {
  const d = demo.data;
  const data: AgriSeriesData = {
    site: { name: d.site.name, osmWay: d.site.osmWay, areaHa: d.site.areaHa, centroid: d.site.centroid },
    scenes: d.scenes,
    weather: d.weather,
    soil: { textureClass: d.soil.textureClass, hydrologicSoilGroup: d.soil.hydrologicSoilGroup },
    offsets: d.offsets,
    derivedFrom: { path: VINEYARD_DEMO_FIXTURE_PATH, contentHash: demo.provenance.contentHash },
  };
  return {
    provenance: {
      source: "Kakheti vineyard demonstration fixture: Sentinel-2 L2A field statistics, NASA POWER daily weather, Telavi GHCN-d rain check",
      url: "https://earth-search.aws.element84.com/v1",
      retrievedAt: demo.provenance.retrievedAt,
      license: "Contains modified Copernicus Sentinel data; NASA POWER open data; NOAA NCEI (U.S. Government work); OpenStreetMap ODbL 1.0",
      evidence: "measured (satellite field statistics) and reference (reanalysis weather)",
      contentHash: stableHash(data),
      caveats: demo.provenance.caveats,
    },
    data,
  };
}
