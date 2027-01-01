import type { FuturesBaseline } from "./types";

/** A small invented neighborhood for tests. Round numbers, no real place. */
export function testBaseline(): FuturesBaseline {
  return {
    schemaVersion: "futures/1",
    place: { nta: "TEST", name: "Test place", landAreaM2: 1_000_000, substrateLabel: "test", substrateManifestHash: "sha256:test", coveredPct: 100 },
    buildings: { count: 100, withGround: 100, roofAreaM2: 300_000, groundFt: { startFt: 2, counts: [1, 0, 0, 10, 10, 10, 10, 10, 10, 10, 10, 10, 9] } },
    streets: { areaM2: 200_000, curbLaneM: 20_000, curbLaneUnknownSegments: 1, sidewalkM2: 150_000 },
    green: { parkM2: 60_000, streetTrees: 900, canopyPct: 12, canopySurveyYear: 2021, trackedAssets: 0 },
    access: {
      corners: 100,
      cornersWithin400: [40, 60, 80],
      stations: [
        { name: "Open", routes: "1", lat: 0, lon: 0, stepFree: true, order: null },
        { name: "First", routes: "2", lat: 0, lon: 0, stepFree: false, order: 1 },
        { name: "Second", routes: "3", lat: 0, lon: 0, stepFree: false, order: 2 },
      ],
      ramps: { surveyed: 220, measured: 200, slopeWithinLimit: 120, warningGood: 130, passesScreen: 80, maxSlopePct: 8.33, surveyedFrom: "2018-05", surveyedTo: "2019-10" },
    },
    energy: {
      groups: [
        { use: "office", properties: 20, floorAreaFt2: 10_000_000, siteEnergyKbtu: 700_000_000 },
        { use: "housing", properties: 30, floorAreaFt2: 5_000_000, siteEnergyKbtu: 300_000_000 },
      ],
      kept: 50,
      dropped: { campusChild: 0, missing: 0, implausible: 0 },
    },
    sandyCheck: { levelFt: 11.27, both: 50, modelOnly: 10, recordOnly: 5, neither: 35 },
    sources: [],
    hash: "sha256:test",
  };
}
