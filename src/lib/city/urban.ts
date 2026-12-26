import { FT3_PER_M3, keptOut, type FieldBrief } from "@/lib/agri/parkingFieldBrief";
import { MM_PER_INCH } from "@/lib/agri/runoff";

/** Export only a screened comparison. Never include site names, notes, map picks or browser state. */
export function urbanStudy(brief: FieldBrief, trees: boolean, osmWayUrl?: string) {
  const option = (index: number, percent: number) => ({
    percent,
    retainedFt3: keptOut(brief, brief.options[index]).central * FT3_PER_M3,
  });
  return {
    format: "mannahatta-urban-v1",
    source: osmWayUrl ? "© OpenStreetMap contributors · ODbL 1.0 · " + osmWayUrl : "User outline",
    corners: brief.site.ring.slice(0, -1),
    areaM2: brief.site.areaM2,
    rainIn: brief.storm.mm / MM_PER_INCH,
    baselineFt3: brief.baseline * FT3_PER_M3,
    garden: option(0, brief.scenario.edgesPct),
    paving: option(1, brief.scenario.permeablePct),
    trees,
  };
}
