import { stableHash } from "@/lib/counterfactual/hashing";
import { type BriefSite } from "@/lib/agri/parkingFieldBrief";
import { middleOf, outlineAreaM2, type LngLat } from "@/lib/agri/siteBrief";
import data from "./dc-lots.json";

/** No cadastral inference from a building pick. Only these public ways become tour stops. */
export const lots = data.sites.map(({ osmWay, version, source, label, ring: points }) => {
  const ring = points as LngLat[];
  const [lng, lat] = middleOf(ring);
  const site: BriefSite = {
    name: label,
    location: "South Capitol Street, Washington, DC",
    ring,
    areaM2: outlineAreaM2(ring),
    outlineBasis: "inside the mapped parking outline",
    credit: "Outline © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright",
    counts: [],
    records: [
      [{ text: "OpenStreetMap way " + osmWay + " (v" + version + ")", href: source }, " maps surface parking. Current layout and stall count are unverified."],
      ["No local gauge, soil or grade record was used."],
    ],
    soil: null,
    grade: null,
    rain: null,
    planNote: ", used here for comparison only, not a DC rule",
    retrievedAt: data.snapshot,
    contentHash: stableHash({ osmWay, version, ring }),
    path: "/city",
    params: { lot: String(osmWay) },
  };
  return { site, source, stop: { id: String(osmWay), name: label, at: [lat, lng] as [number, number] } };
});

export type Lot = (typeof lots)[number];
export const stops = lots.map((lot) => lot.stop);
export const lotById = (id: unknown) => lots.find((lot) => lot.stop.id === id);
