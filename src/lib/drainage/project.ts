import { SQ_FT_PER_M2 } from "@/lib/agri/gi";
import { briefQuery, buildBrief, parkingFieldComparison, readScenario, type BriefSite, type FieldOption } from "@/lib/agri/parkingFieldBrief";
import { MM_PER_INCH } from "@/lib/agri/runoff";
import { ownBriefSite, readOwnSite } from "@/lib/agri/siteBrief";
import { halfStreetLot } from "@/lib/city/halfStreet";
import { lotById } from "@/lib/city/lots";
import { stableHash } from "@/lib/counterfactual/hashing";
import { decimal, depthIn, EXAMPLE, MAX_FT2, MIN_FT2, validateDesign, type Design } from "./design";

export interface Project {
  site: Pick<BriefSite, "name" | "location" | "ring" | "areaM2" | "credit">;
  id: string;
  back: string;
  query: string;
  areaFt2: number;
  initial: Design;
  source: string;
  jurisdiction: "dc" | "nyc" | "unknown";
  layouts: Record<"garden" | "paving" | "both", Partial<Design>>;
}

const pct = (share: number) => Number((100 * share).toFixed(6));

function treatmentLayouts(areaM2: number, [g, v]: FieldOption[]): Project["layouts"] {
  return {
    garden: {
      gardenPct: pct(g.allocation.footprintShare),
      gardenRunon: pct(g.contributingM2 / areaM2),
      pavingPct: 0,
      pavingRunon: 0,
      pavingDrain: 0,
    },
    paving: {
      pavingPct: pct(v.allocation.footprintShare),
      pavingRunon: pct(v.contributingM2 / areaM2),
      gardenPct: 0,
      gardenRunon: 0,
      gardenDrain: 0,
    },
    both: { gardenPct: EXAMPLE.gardenPct, gardenRunon: EXAMPLE.gardenRunon, pavingPct: EXAMPLE.pavingPct, pavingRunon: EXAMPLE.pavingRunon },
  };
}

// Use a label and measured area only. An invented polygon would suggest a
// location, weather grid, or jurisdiction we don't actually know.
export function measuredSite(name: string, raw: string) {
  const areaFt2 = decimal(raw);
  if (!name.trim() || name.length > 60 || /[\p{Cc}\p{Cf}]/u.test(name) || areaFt2 === null || areaFt2 < MIN_FT2 || areaFt2 > MAX_FT2) return null;
  return { name: name.trim(), areaFt2 };
}

function measuredProject(p: URLSearchParams): Project | null {
  if ([...p.keys()].some((k) => !["lot", "name", "area"].includes(k))) return null;
  const measured = measuredSite(p.get("name") ?? "", p.get("area") ?? "");
  if (!measured) return null;
  const { name, areaFt2 } = measured;
  const areaM2 = areaFt2 / SQ_FT_PER_M2;
  const layouts = treatmentLayouts(areaM2, parkingFieldComparison(areaM2, MM_PER_INCH).options);
  return {
    site: {
      name,
      areaM2,
      ring: [],
      location: "Single paved catchment",
      credit: "Area supplied by the preparer. No mapped boundary or verified survey.",
    },
    areaFt2,
    id: stableHash({ measured }),
    query: p.toString(),
    back: "/brief",
    layouts,
    initial: { ...EXAMPLE, ...layouts.garden, rainIn: 1 },
    jurisdiction: "unknown",
    source: "Illustrative one-inch storm. Replace the sample layout, grade and outlet with project data.",
  };
}

/** Read a deep link without silently substituting a different lot or storm. */
export function projectFromParams(p: URLSearchParams, queens?: BriefSite): Project | null {
  if ([...p.keys()].some((k) => p.getAll(k).length !== 1) || p.toString().length > 4096) return null;
  const own = p.has("outline");
  const lot = p.get("lot");
  if (own && p.has("lot")) return null;
  if (lot === "measured") return measuredProject(p);
  const half = !p.size || (lot === halfStreetLot.stop.id && p.get("layout") === "both");
  const drawn = own ? readOwnSite(p) : null;
  const site = half ? halfStreetLot.site : own ? drawn && ownBriefSite(drawn, null, new Date()) : lot === "queens" ? queens : lotById(lot)?.site;
  if (!site || !site.ring?.length) return null;
  const areaFt2 = site.areaM2 * SQ_FT_PER_M2;
  // Drawn area is derived from the exact coordinates using trig functions
  // that can round differently across engines. Keep the full ring in the ID.
  const id = stableHash({ ring: site.ring, areaFt2: own ? Number(areaFt2.toFixed(4)) : areaFt2 });
  const jurisdiction = own ? "unknown" : lot === "queens" ? "nyc" : "dc";
  const scenario = readScenario(p);
  const daily = own && ["typical", "heavy", "max"].includes(scenario.stormId);
  const dailyMm = decimal(p.get("dailyMm") ?? "");
  if (daily && (!dailyMm || !p.get("gauge"))) return null;
  if (!daily && p.has("dailyMm")) return null;
  const result = buildBrief(site, daily ? { ...scenario, stormId: "own", ownIn: dailyMm! / MM_PER_INCH } : scenario);
  if (!result.ok) return null;

  const layouts = treatmentLayouts(site.areaM2, result.brief.options);
  let initial: Design;
  let source: string, back: string;
  if (half) {
    if ([...p.keys()].some((k) => !["lot", "layout", "rain", "free", "storage"].includes(k))) return null;
    const depth = p.get("storage") ?? "central";
    if (depth !== "low" && depth !== "central") return null;
    initial = {
      ...EXAMPLE,
      rainIn: decimal(p.get("rain") ?? "4") ?? NaN,
      availablePct: decimal(p.get("free") ?? "100") ?? NaN,
      gardenDepth: depthIn("garden", depth),
      pavingDepth: depthIn("paving", depth),
    };
    source = "Half Street field study. The outlet and low point are illustrative.";
    back = "/city/half-street";
  } else {
    const allowed = [
      "layout",
      "garden",
      "paving",
      "storm",
      "depth",
      "basis",
      "gardencost",
      "pavingcost",
      ...(own ? ["outline", "name", "spaces", "gauge", "dailyMm"] : ["lot"]),
    ];
    if ([...p.keys()].some((k) => !allowed.includes(k))) return null;
    if (p.has("gauge") && !/^[a-z0-9_-]{1,32}$/i.test(p.get("gauge")!)) return null;
    if (scenario.stormId !== "own" && (p.has("depth") || p.has("basis"))) return null;
    if (daily && dailyMm! < 1) return null;
    const layout = p.get("layout") ?? "edges";
    if (layout !== "edges" && layout !== "permeable") return null;
    const { storm } = result.brief;
    initial = {
      ...EXAMPLE,
      ...layouts[layout === "edges" ? "garden" : "paving"],
      rainIn: Number((storm.mm / MM_PER_INCH).toFixed(8)),
      durationMin: daily || storm.basis === "gauge" ? 1440 : EXAMPLE.durationMin,
    };
    source = daily ? `Daily total from brief link · ${p.get("gauge")}, not rechecked.` : `${storm.label} · ${storm.detail}.`;
    const params = { ...site.params, ...(own && p.has("gauge") ? { gauge: p.get("gauge")! } : {}) };
    back = site.path + "?" + briefQuery({ params }, scenario);
  }
  if (Object.keys(validateDesign(initial, areaFt2)).length) return null;
  return { site, areaFt2, initial, source, jurisdiction, id, back, query: p.toString(), layouts };
}
