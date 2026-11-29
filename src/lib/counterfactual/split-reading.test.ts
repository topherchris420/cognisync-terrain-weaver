import { describe, expect, it } from "vitest";
import type { SimulationResponse } from "@/lib/simulation-types";
import { splitReading } from "./split-reading";

const run = (surface: "now" | "possible", overrides: Partial<SimulationResponse["metadata"]> = {}): SimulationResponse => ({
  flow_paths: [], risk_zones: [], impact_points: [],
  metadata: {
    processed_area_km2: 1, cells_analyzed: 16, computation_time_ms: 0,
    runoff_volume_m3: surface === "now" ? 100 : 80,
    storm_hash: "test-storm", rainfall_mm: 50, duration_min: 60, extent_hash: "test-extent",
    land_cover_hash: "test-cover", elevation_hash: "test-dem", elevation_status: "observed",
    model: "test-model", modifier_hash: surface, substrate_hash: "test-substrate",
    ...overrides,
  },
});

describe("split map evidence", () => {
  it("does not confuse illustrative land cover with observed elevation", () => {
    expect(splitReading(true, run("now"), run("possible"))).toEqual({
      cover: "Illustrative land cover",
      basis: "Same storm and terrain",
      headline: "20% less modeled runoff",
      terrain: "Elevation from terrain tiles",
    });
    expect(splitReading(false, run("now"), run("possible", { elevation_status: "illustrative" }))).toMatchObject({
      cover: "AI-estimated land cover", terrain: "Illustrative terrain",
    });
  });

  it("withholds intervention-effect copy for missing or mismatched comparison identities", () => {
    expect(splitReading(false, run("now"))).toMatchObject({
      basis: "Pair not available", headline: "Runoff comparison unavailable", terrain: "Terrain source not confirmed",
    });
    for (const override of [{ storm_hash: "different" }, { elevation_hash: undefined }, { modifier_hash: "now" }]) {
      expect(splitReading(false, run("now"), run("possible", override))).toMatchObject({
        basis: "Inputs differ or are missing", headline: "Not a controlled comparison",
      });
    }
  });

  it("does not invent a percentage when baseline runoff is zero", () => {
    const dry = run("now", { runoff_volume_m3: 0 });
    expect(splitReading(false, dry, run("possible")).headline).toBe("More modeled runoff");
    expect(splitReading(false, dry, run("possible", { runoff_volume_m3: 0 })).headline).toBe("No change in modeled runoff");
    expect(splitReading(false, dry, run("possible", { runoff_volume_m3: NaN })).headline).toBe("Runoff comparison unavailable");
  });
});
