import { stormCapture, type GiAllocation } from "./gi";

export const FLUSHING_PARKING_RECORD = {
  address: "135-23 39th Avenue, Queens, NY",
  total: 82,
  accessible: 4,
  fastCharging: 8,
  checked: "December 11, 2026",
  dotUrl: "https://www.nyc.gov/html/dot/html/motorist/parkinglist.shtml#:~:text=Flushing%20%232%20Municipal%20Parking%20Field",
  osmUrl: "https://www.openstreetmap.org/way/546943598",
} as const;

export const PARKING_FIELD_OPTIONS = [
  { id: "edges", label: "Rain garden", scope: "6% planted edges, 10:1 loading", allocation: { practice: "bioretention", footprintShare: 0.06, loadingRatio: 10 } },
  { id: "permeable", label: "Permeable paving", scope: "30% of the lot, 1.5:1 loading", allocation: { practice: "permeable", footprintShare: 0.3, loadingRatio: 1.5 } },
] satisfies Array<{ id: string; label: string; scope: string; allocation: GiAllocation }>;

export function parkingFieldComparison(areaM2: number, rainfallMm: number) {
  const baseline = stormCapture(areaM2, rainfallMm, []).baselineRunoffM3;
  const options = PARKING_FIELD_OPTIONS.map(({ allocation, ...info }) => {
    const simulate = (storage: "low" | "central" | "high") => stormCapture(areaM2, rainfallMm, [allocation], storage).retrofitRunoffM3;
    return { ...info, central: simulate("central"), lower: simulate("high"), upper: simulate("low") };
  });
  const [a, b] = options;
  return { baseline, options, rangesOverlap: a.lower <= b.upper && b.lower <= a.upper };
}
