import { controlledComparison } from "./controlled";
import { percentChange } from "@/lib/percent-change";
import type { SimulationResponse } from "@/lib/simulation-types";

const validVolume = (value: number | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Describe only the evidence present, and only attribute changes for an identity-checked pair. */
export function splitReading(
  illustrativeCover: boolean,
  now?: SimulationResponse | null,
  possible?: SimulationResponse | null,
) {
  const before = now?.metadata.runoff_volume_m3;
  const after = possible?.metadata.runoff_volume_m3;
  const control = now && possible ? controlledComparison(now, possible) : null;
  const basis = !control ? "Pair not available" : control.valid ? "Same storm and terrain" : "Inputs differ or are missing";
  let headline = "Runoff comparison unavailable";
  if (control && !control.valid) headline = "Not a controlled comparison";
  if (control?.valid && validVolume(before) && validVolume(after)) {
    if (before === after) headline = "No change in modeled runoff";
    else if (before === 0) headline = "More modeled runoff";
    else {
      const change = (before - after) / before * 100;
      if (Number.isFinite(change)) headline = `${percentChange(change)}% ${change > 0 ? "less" : "more"} modeled runoff`;
    }
  }
  const status = [now?.metadata.elevation_status, possible?.metadata.elevation_status];
  const terrain = status.includes("illustrative") ? "Illustrative terrain"
    : status.every((value) => value === "observed") ? "Elevation from terrain tiles" : "Terrain source not confirmed";
  return {
    cover: illustrativeCover ? "Illustrative land cover" : "AI-estimated land cover",
    basis,
    headline,
    terrain,
  };
}
