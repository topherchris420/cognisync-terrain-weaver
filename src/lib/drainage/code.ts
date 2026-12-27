import { z } from "zod";
import { decimal } from "./design";

export const DC_RULE = "https://doee.dc.gov/sites/default/files/dc/sites/doee/documents/21%20DCMR%20Chapter%205_published%2010_31_2025.pdf";
export const NYC_RULE = "https://www.nyc.gov/assets/dep/downloads/pdf/water/stormwater/unified-stormwater-rule/uswr_nyc_stormwater_manual.pdf";
export const SOURCES = {
  dc: { url: DC_RULE, title: "21 DCMR §§ 517, 520.2–4 and 599 · Oct 31, 2025" },
  nyc: { url: NYC_RULE, title: "NYC Stormwater Manual §§ 2.1–2.3, Tables 2.1–2.2, 2.5 · Feb 1, 2024" },
};

const authoritySchema = z.strictObject({
  office: z.string().max(160),
  document: z.string().max(160),
  issued: z.string().max(10),
  through: z.string().max(10),
  outcome: z.enum(["unrecorded", "approved", "conditional", "denied"]),
  conditions: z.string().max(400),
  matches: z.boolean(),
});
export type Authority = z.infer<typeof authoritySchema>;

/** A transcription of an external decision can never change a numeric check. */
export function authorityRecord(a: Authority, today: string) {
  if (a.outcome === "unrecorded") return "No authority decision recorded.";
  if (
    !a.office.trim() ||
    !a.document.trim() ||
    !a.matches ||
    !z.iso.date().safeParse(a.issued).success ||
    a.issued > today ||
    (a.through && (!z.iso.date().safeParse(a.through).success || a.through < a.issued)) ||
    (a.outcome === "conditional" && !a.conditions.trim())
  )
    return "Decision incomplete. Check the issuing office, dates, terms and applicability to this design.";
  if (a.through && a.through < today) return "Reported decision expired. Request a current determination.";
  const outcome = { approved: "approval", conditional: "conditional approval", denied: "denial" }[a.outcome];
  return `Preparer reports ${outcome} by ${a.office}, document ${a.document}, issued ${a.issued}${a.through ? " through " + a.through : ", expiry not recorded"}. Confirm directly with the issuer.`;
}

const value = z.string().max(24);
export const codeSchema = z.strictObject({
  jurisdiction: z.enum(["unknown", "dc", "nyc", "local"]),
  scope: z.boolean(),
  authority: authoritySchema,
  disturbance: value,
  impervious: value,
  compacted: value,
  bmp: value,
  preNatural: z.enum(["unknown", "yes", "no"]),
  newImpervious: value,
  contributing: value,
  group: z.enum(["unknown", "A", "B", "C", "D"]),
  onSite: value,
  offSite: value,
  managed: value,
  reduced: value,
  rule: z.string().max(160),
  target: value,
  reference: z.string().max(160),
  peaks: z.boolean(),
  twoBefore: value,
  twoAfter: value,
  fifteenBefore: value,
  fifteenAfter: value,
  hundredApplies: z.enum(["unknown", "yes", "no"]),
  hundredBefore: value,
  hundredAfter: value,
});
export type CodeInput = z.infer<typeof codeSchema>;
export type Jurisdiction = CodeInput["jurisdiction"];
export const blankCode = (jurisdiction: Jurisdiction = "unknown"): CodeInput => ({
  authority: { office: "", document: "", issued: "", through: "", outcome: "unrecorded", conditions: "", matches: false },
  jurisdiction,
  scope: false,
  disturbance: "",
  impervious: "",
  compacted: "",
  bmp: "",
  preNatural: "unknown",
  newImpervious: "",
  contributing: "",
  group: "unknown",
  onSite: "",
  offSite: "",
  managed: "",
  reduced: "",
  rule: "",
  target: "",
  reference: "",
  peaks: false,
  twoBefore: "",
  twoAfter: "",
  fifteenBefore: "",
  fifteenAfter: "",
  hundredApplies: "unknown",
  hundredBefore: "",
  hundredAfter: "",
});
export type Check = {
  criterion: string;
  unit: "gal" | "ft³" | "ft³/s";
  required: number | null;
  credited: number | null;
  status: "meets" | "short" | "unknown";
};
export type Determination = {
  status: "meets" | "short" | "unknown" | "below";
  reason: string;
  checks: Check[];
};

export const CODE_LABEL = {
  unknown: "Review needed",
  below: "Below this trigger",
  meets: "Selected checks met",
  short: "Shortfall found",
};

const SOIL = { A: 0.55, B: 0.4, C: 0.3, D: 0.2 };
const usable = (s: string) => {
  const v = decimal(s);
  return v !== null && v <= 1e9 ? v : null;
};

function test(criterion: string, unit: Check["unit"], required: number, credited: number | null): Check {
  // Allow only arithmetic roundoff at equality, never a fixed amount of
  // free credit (which could exceed a small local requirement).
  const tolerance = 8 * Number.EPSILON * required;
  return { criterion, unit, required, credited, status: credited === null ? "unknown" : credited + tolerance >= required ? "meets" : "short" };
}

function unknown(reason: string): Determination {
  return { status: "unknown", reason, checks: [] };
}

function peak(criterion: string, before: string, after: string): Check {
  const required = usable(before);
  const credited = usable(after);
  return {
    criterion,
    unit: "ft³/s",
    required,
    credited,
    status: required === null || credited === null ? "unknown" : credited <= required ? "meets" : "short",
  };
}

function combine(checks: Check[], i: CodeInput): Determination {
  if (!i.scope || !i.reference.trim()) {
    return {
      status: "unknown",
      reason: !i.scope
        ? "Confirm jurisdiction, applicability and exclusions with the reviewer."
        : "Add the plan or calculation reference for the credited volumes.",
      checks: checks.map((c) => ({ ...c, credited: null, status: "unknown" })),
    };
  }
  if (checks.some((c) => c.status === "short")) return { status: "short", reason: "At least one reported value misses its limit.", checks };
  if (i.jurisdiction === "dc" && i.peaks && i.hundredApplies === "unknown")
    return { status: "unknown", reason: "Confirm whether the 100-year peak limit applies.", checks };
  if (checks.some((c) => c.status === "unknown"))
    return { status: "unknown", reason: "Enter each documented value. Use 0 for no credit. Leave unknowns blank.", checks };
  return { status: "meets", reason: "Reported values meet these numeric tests only. The authority must review the project.", checks };
}

/**
 * Rule inputs come from a project plan and credit schedule, never the mapped
 * lot or the simulated storm. A volume that can be detained may not be
 * eligible for retention, runoff reduction or water-quality credit.
 */
export function determineCode(i: CodeInput): Determination {
  if (!codeSchema.safeParse(i).success) return unknown("Check the rule inputs.");
  const { jurisdiction } = i;
  if (jurisdiction === "unknown") return unknown("Select a jurisdiction or enter a documented local volume requirement.");
  if (jurisdiction === "local") {
    const target = usable(i.target);
    if (!i.rule.trim() || !target) return unknown("Identify the jurisdiction, edition and clause and enter a positive minimum in ft³.");
    return combine([test("Local minimum volume", "ft³", target, usable(i.managed))], i);
  }
  const disturbance = usable(i.disturbance);
  if (disturbance === null) return unknown("Enter the disturbed area for the entire common plan.");
  const below = (reason: string): Determination =>
    i.scope ? { status: "below", reason, checks: [] } : unknown("Confirm scope before relying on a threshold. Other requirements may still apply.");
  if (jurisdiction === "dc") {
    if (disturbance < 5000) return below("Under 5,000 ft² disturbed. Check substantial improvement and other rules separately.");
    const impervious = usable(i.impervious);
    if (impervious === null) return unknown("Enter post-project impervious cover in ft².");
    if (impervious < 2500 && i.preNatural === "unknown") return unknown("Confirm whether any natural cover existed before the project.");
    if (impervious < 2500 && i.preNatural === "no")
      return below("No prior natural cover and less than 2,500 ft² impervious after work. Check other project triggers.");
    const compacted = usable(i.compacted),
      bmp = usable(i.bmp);
    if (compacted === null || bmp === null || impervious + compacted + bmp === 0)
      return unknown("Enter distinct post-project cover areas. Use 0 for absent categories. All-natural post-project sites need review.");
    // §520.3(a) uses the statutory conversion of 7.48 gal/ft³. Natural cover has a zero coefficient.
    const required = (1.2 * (0.25 * compacted + 0.95 * (impervious + bmp)) * 7.48) / 12;
    const on = usable(i.onSite),
      off = usable(i.offSite);
    const checks = [
      test("§520.4(a) · on-site minimum", "gal", required / 2, on),
      test("§520.3–4 · total retention", "gal", required, on === null || off === null ? null : on + off),
    ];
    if (i.peaks) {
      checks.push(peak("§520.2(a) · 2-year peak", i.twoBefore, i.twoAfter), peak("§520.2(b) · 15-year peak", i.fifteenBefore, i.fifteenAfter));
      if (i.hundredApplies === "yes") checks.push(peak("§520.2(c) · 100-year peak", i.hundredBefore, i.hundredAfter));
    }
    return combine(checks, i);
  }
  const created = usable(i.newImpervious);
  if (created === null) return unknown("Enter new impervious area relative to the five-year minimum.");
  if (disturbance < 20000 && created < 5000)
    return below("Under both NYC construction permit area triggers. Sewer connection and other requirements can still apply.");
  const area = usable(i.contributing),
    impervious = usable(i.impervious);
  if (!area || impervious === null || impervious > area || created > impervious)
    return unknown(
      "Check total contributing area, impervious cover within it and new impervious area. They must decrease in that order or be equal."
    );
  const managed = usable(i.managed),
    reduced = usable(i.reduced);
  if (managed !== null && reduced !== null && reduced > managed)
    return unknown("Credited runoff reduction cannot exceed the water quality volume managed in this calculation.");
  const waterQuality = (1.5 / 12) * area * (0.05 + 0.009 * ((100 * impervious) / area));
  const quality = test("Eq. 2.1 · water quality", "ft³", waterQuality, managed);
  if (created > 0 && i.group === "unknown") {
    const result = combine([quality], i);
    return {
      ...result,
      status: result.status === "short" ? "short" : "unknown",
      reason: "A documented soil group is needed for minimum runoff reduction.",
    };
  }
  const reduction = (1.5 / 12) * 0.95 * created * (i.group === "unknown" ? 0 : SOIL[i.group]);
  return combine([quality, test("Eq. 2.2 · minimum runoff reduction", "ft³", reduction, reduced)], i);
}
