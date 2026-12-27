import { stormCapture, type GiAllocation } from "@/lib/agri/gi";
import { OWN_STORM_IN } from "@/lib/agri/parkingFieldBrief";
import { MM_PER_INCH } from "@/lib/agri/runoff";
import { lotById } from "./lots";
import { HALF_STREET_ID, HALF_STREET_LAYOUT as layout } from "./halfStreetLayout";

const lot = lotById(HALF_STREET_ID);
if (!lot) throw new Error("Missing Half Street SW parking outline (OSM way 48110941).");
export const halfStreetLot = lot;

const FT3_PER_M3 = 1 / 0.3048 ** 3;

// Separate catchments. Each receives direct rain plus runoff from its own asphalt.
const allocations: GiAllocation[] = [
  { practice: "permeable", footprintShare: layout.pavingPct / 100, loadingRatio: layout.pavingRunon / layout.pavingPct },
  { practice: "bioretention", footprintShare: layout.gardenPct / 100, loadingRatio: layout.gardenRunon / layout.gardenPct },
];

/**
 * Half Street SW event screen. Each practice starts with the given percentage
 * of its effective storage available. No infiltration or outlet release is
 * credited during the storm. Overflow has no assumed destination or timing.
 */
export function halfStreetStorm(rainIn: number, availablePercent: number, storage: "central" | "low" = "central") {
  if (!Number.isFinite(rainIn) || rainIn < 0 || rainIn > OWN_STORM_IN.max) {
    throw new RangeError(`Rain depth must be between 0 and ${OWN_STORM_IN.max} inches.`);
  }
  if (!Number.isFinite(availablePercent) || availablePercent < 0 || availablePercent > 100) {
    throw new RangeError("Available storage must be between 0 and 100 percent.");
  }
  if (storage !== "central" && storage !== "low") throw new RangeError("Unknown storage depth.");

  const event = stormCapture(halfStreetLot.site.areaM2, rainIn * MM_PER_INCH, allocations, storage);
  const [paving, garden] = event.perPractice.map(({ inflowM3, storageM3 }) => {
    const inflow = inflowM3 * FT3_PER_M3;
    const capacity = storageM3 * FT3_PER_M3 * (availablePercent / 100);
    const stored = Math.min(inflow, capacity);
    return { inflow, capacity, stored, overflow: inflow - stored };
  });

  return {
    baselineFt3: event.baselineRunoffM3 * FT3_PER_M3,
    inflowFt3: paving.inflow + garden.inflow,
    capacityFt3: paving.capacity + garden.capacity,
    storedFt3: paving.stored + garden.stored,
    overflowFt3: paving.overflow + garden.overflow,
    pavingOverflowFt3: paving.overflow,
    gardenOverflowFt3: garden.overflow,
  };
}
