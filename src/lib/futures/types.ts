import type { EvidenceStatus } from "@/lib/evidence/status";

/** Provenance kept with every frozen fixture of the lab. */
export interface FuturesProvenance {
  sourceId: string;
  source: string;
  provider: string;
  url: string;
  query: string;
  datasetVersion: string | null;
  /** SHA-256 of the response the totals were made from. The rows are not kept. */
  responseHash: string;
  recordsRead: number;
  license: string;
  evidence: EvidenceStatus;
  method: string;
  caveats: string[];
  retrievedAt: string;
  contentHash: string;
}

export interface FuturesFixture<T> {
  provenance: FuturesProvenance;
  data: T;
}

export interface FuturesStation {
  name: string;
  routes: string;
  lat: number;
  lon: number;
  /** The MTA's ADA field is 1. Partial access (2) is not counted as step-free. */
  stepFree: boolean;
  /** Place in the rebuild order, 1 first; null when it is already step-free. */
  order: number | null;
}

export interface SourceNote {
  id: string;
  title: string;
  provider: string;
  url: string;
  retrieved: string;
  evidence: EvidenceStatus;
  records: number | null;
  method: string;
  caveats: string[];
  contentHash: string;
}

/** Everything the scenario model knows about the neighborhood today. Totals only. */
export interface FuturesBaseline {
  schemaVersion: "futures/1";
  place: { nta: string; name: string; landAreaM2: number; substrateLabel: string; substrateManifestHash: string; coveredPct: number };
  buildings: {
    count: number;
    withGround: number;
    roofAreaM2: number;
    /** Buildings by recorded ground elevation, whole feet NAVD88: counts[i] stand at startFt + i. */
    groundFt: { startFt: number; counts: number[] };
  };
  streets: { areaM2: number; curbLaneM: number; curbLaneUnknownSegments: number; sidewalkM2: number };
  green: { parkM2: number; streetTrees: number; canopyPct: number; canopySurveyYear: number; trackedAssets: number };
  access: {
    corners: number;
    /** cornersWithin400[k]: corners within a 400 m walk of a step-free station once the first k stations in order are rebuilt. */
    cornersWithin400: number[];
    stations: FuturesStation[];
    ramps: {
      surveyed: number;
      measured: number;
      slopeWithinLimit: number;
      warningGood: number;
      passesScreen: number;
      maxSlopePct: number;
      surveyedFrom: string;
      surveyedTo: string;
    };
  };
  energy: {
    groups: Array<{ use: "office" | "housing" | "hotel" | "other"; properties: number; floorAreaFt2: number; siteEnergyKbtu: number }>;
    kept: number;
    dropped: { campusChild: number; missing: number; implausible: number };
  };
  /** The flood rule run against 2012: buildings by what the rule says and what the mapped zone says. */
  sandyCheck: { levelFt: number; both: number; modelOnly: number; recordOnly: number; neither: number };
  sources: SourceNote[];
  hash: string;
}

/**
 * Geometry for the model table. Every coordinate is a whole number of
 * `unitM` metres from the plate's centre, x east and y north, flattened to
 * [x0, y0, x1, y1, …]. No identifier, name or address travels with a shape.
 */
export interface FuturesScene {
  schemaVersion: "futures-scene/1";
  unitM: number;
  radiusM: number;
  /** Ground height, tenths of a metre NAVD88, rows from the north-west corner of the square around the plate. */
  ground: { cellM: number; size: number; decimetres: number[] };
  land: number[][];
  boundary: number[][];
  /** Parts of the boundary that face open water, where a gate line is drawn. */
  waterfront: number[][];
  parks: number[][];
  /** [flags, ground ft, height m, shuffle rank, ring]; flags: 1 inside the neighborhood, 2 on a commercial or office lot. */
  buildings: Array<[number, number, number, number, number[]]>;
  /** [inside 0/1, width m, curb lanes, shuffle rank, line] */
  streets: Array<[number, number, number, number, number[]]>;
  trees: number[];
  /** [x, y, stations rebuilt before this corner is near one; -1 never] */
  corners: number[];
  stations: Array<{ name: string; routes: string; x: number; y: number; order: number | null }>;
  hash: string;
}
