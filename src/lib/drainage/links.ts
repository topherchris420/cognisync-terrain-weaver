import { briefQuery, type FieldBrief, type FieldOptionId } from "@/lib/agri/parkingFieldBrief";
import { HALF_STREET_ID } from "@/lib/city/halfStreetLayout";

/** Carry the existing brief, not private field or contract records. A local
 * gauge daily total is carried explicitly so no second lookup is needed. */
export function drainageLink(brief: FieldBrief, layout: FieldOptionId = "edges") {
  const p = new URLSearchParams(briefQuery(brief.site, brief.scenario));
  if (brief.site.path === "/demos/parking-lot/brief") p.set("lot", "queens");
  if (p.has("outline") && brief.storm.basis === "gauge") p.set("dailyMm", String(brief.storm.mm));
  p.set("layout", layout);
  return "/drainage?" + p;
}

export const halfStreetLink = (rain: number, free: number, low: boolean) =>
  "/drainage?" +
  new URLSearchParams({ lot: HALF_STREET_ID, layout: "both", rain: String(rain), free: String(free), storage: low ? "low" : "central" });
