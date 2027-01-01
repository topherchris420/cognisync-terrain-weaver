/**
 * Turning rows about single properties and ramps into neighborhood totals.
 * Runs while fetching; the rows themselves are never written to the repository.
 */
export interface EnergyRow {
  property_id: string;
  parent_property_id?: string;
  primary_property_type_self?: string;
  site_eui_kbtu_ft?: string;
  site_energy_use_kbtu?: string;
  property_gfa_self_reported?: string;
}

export type EnergyUse = "office" | "housing" | "hotel" | "other";

export interface EnergyGroup {
  use: EnergyUse;
  properties: number;
  floorAreaFt2: number;
  siteEnergyKbtu: number;
}

export interface EnergySummary {
  groups: EnergyGroup[];
  kept: number;
  dropped: { campusChild: number; missing: number; implausible: number };
}

/** A group smaller than this is never published on its own. */
export const MIN_GROUP = 10;
export const EUI_PLAUSIBLE: [number, number] = [10, 500];

const USE: Record<string, EnergyUse> = {
  Office: "office",
  "Financial Office": "office",
  "Medical Office": "office",
  "Multifamily Housing": "housing",
  "Residence Hall/Dormitory": "housing",
  "Senior Living Community": "housing",
  Hotel: "hotel",
};

const number = (value: string | undefined): number | null => {
  const n = Number(value);
  return value !== undefined && value.trim() !== "" && Number.isFinite(n) ? n : null;
};

export function summarizeEnergy(rows: EnergyRow[]): EnergySummary {
  const ids = new Set(rows.map((row) => String(row.property_id)));
  const dropped = { campusChild: 0, missing: 0, implausible: 0 };
  const groups = new Map<EnergyUse, EnergyGroup>();
  let kept = 0;
  for (const row of rows) {
    const parent = row.parent_property_id;
    if (parent && parent !== String(row.property_id) && ids.has(parent)) {
      dropped.campusChild += 1;
      continue;
    }
    const area = number(row.property_gfa_self_reported);
    const energy = number(row.site_energy_use_kbtu);
    const eui = number(row.site_eui_kbtu_ft);
    if (!area || energy === null || eui === null) {
      dropped.missing += 1;
      continue;
    }
    if (eui < EUI_PLAUSIBLE[0] || eui > EUI_PLAUSIBLE[1]) {
      dropped.implausible += 1;
      continue;
    }
    kept += 1;
    const use = USE[row.primary_property_type_self ?? ""] ?? "other";
    const group = groups.get(use) ?? { use, properties: 0, floorAreaFt2: 0, siteEnergyKbtu: 0 };
    group.properties += 1;
    group.floorAreaFt2 += area;
    group.siteEnergyKbtu += energy;
    groups.set(use, group);
  }
  const other = groups.get("other") ?? { use: "other" as const, properties: 0, floorAreaFt2: 0, siteEnergyKbtu: 0 };
  for (const group of [...groups.values()]) {
    if (group.use === "other" || group.properties >= MIN_GROUP) continue;
    other.properties += group.properties;
    other.floorAreaFt2 += group.floorAreaFt2;
    other.siteEnergyKbtu += group.siteEnergyKbtu;
    groups.delete(group.use);
  }
  groups.delete("other");
  const order: EnergyUse[] = ["office", "housing", "hotel"];
  const out = order.flatMap((use) => groups.get(use) ?? []);
  if (other.properties >= MIN_GROUP) out.push(other);
  else if (other.properties > 0) throw new Error(`Only ${other.properties} properties would be published as 'other'; the group must be at least ${MIN_GROUP}.`);
  return {
    groups: out.map((g) => ({ ...g, floorAreaFt2: Math.round(g.floorAreaFt2), siteEnergyKbtu: Math.round(g.siteEnergyKbtu) })),
    kept,
    dropped,
  };
}

export interface RampRow {
  ramp_running_slope_total?: string;
  dws_conditions?: string;
  geocyclora?: string;
}

export interface RampSummary {
  surveyed: number;
  measured: number;
  slopeWithinLimit: number;
  warningGood: number;
  passesScreen: number;
  maxSlopePct: number;
  surveyedFrom: string;
  surveyedTo: string;
}

/** 1:12, the steepest running slope the ADA Standards allow for a new ramp. */
export const MAX_RAMP_SLOPE_PCT = 8.33;

export function summarizeRamps(rows: RampRow[]): RampSummary {
  const out = { surveyed: rows.length, measured: 0, slopeWithinLimit: 0, warningGood: 0, passesScreen: 0 };
  const dates = rows.flatMap((row) => (row.geocyclora ? [row.geocyclora.slice(0, 7)] : [])).sort();
  for (const row of rows) {
    const slope = number(row.ramp_running_slope_total);
    if (slope === null || Math.abs(slope) >= 900 || !row.dws_conditions) continue;
    out.measured += 1;
    const slopeOk = Math.abs(slope) <= MAX_RAMP_SLOPE_PCT;
    const warningOk = /good/i.test(row.dws_conditions);
    if (slopeOk) out.slopeWithinLimit += 1;
    if (warningOk) out.warningGood += 1;
    if (slopeOk && warningOk) out.passesScreen += 1;
  }
  return { ...out, maxSlopePct: MAX_RAMP_SLOPE_PCT, surveyedFrom: dates[0] ?? "", surveyedTo: dates[dates.length - 1] ?? "" };
}
