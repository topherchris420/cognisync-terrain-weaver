import { z } from "zod";
import { CELLS, decimal, LABEL, PRACTICE, type Cell, type Design } from "./design";

const testSchema = z.strictObject({
  readings: z.string().max(300),
  date: z.string().max(10),
  validThrough: z.string().max(10),
  report: z.string().max(160),
  bottomPct: z.string().max(24),
  factor: z.string().max(24),
  reviewed: z.boolean(),
  asBuilt: z.boolean(),
});
const agreementSchema = z.strictObject({
  provider: z.string().max(120),
  document: z.string().max(160),
  minimum: z.string().max(24),
  start: z.string().max(10),
  end: z.string().max(10),
  conditions: z.string().max(400),
  remedy: z.string().max(400),
  signed: z.boolean(),
});
export const evidenceSchema = z.strictObject({ garden: testSchema, paving: testSchema, agreement: agreementSchema });
export type FieldTest = z.infer<typeof testSchema>;
export type Agreement = z.infer<typeof agreementSchema>;
export type Evidence = z.infer<typeof evidenceSchema>;
const blankTest = (): FieldTest => ({
  readings: "",
  date: "",
  validThrough: "",
  report: "",
  bottomPct: "100",
  factor: "2",
  reviewed: false,
  asBuilt: false,
});
export const blankEvidence = (): Evidence => ({
  garden: blankTest(),
  paving: blankTest(),
  agreement: { provider: "", document: "", minimum: "", start: "", end: "", conditions: "", remedy: "", signed: false },
});

export function localDay(now: Date) {
  return [String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}
const isDay = (v: string) => z.iso.date().safeParse(v).success;

/** Lowest stabilized native-soil result at the proposed base. Never credit a
 * mapped soil, a provider's promise, initial falling-head rate or a drain. */
function credit(d: Design, c: Cell, field: FieldTest, today: string) {
  const readings = field.readings.split(",").map(decimal);
  const minimum = readings.every((v): v is number => v !== null && v <= 100) ? Math.min(...readings) : null;
  const factor = decimal(field.factor);
  const bottom = decimal(field.bottomPct);
  const problems: string[] = [];
  if (minimum === null) problems.push("Enter all stabilized bottom tests in in/h, separated by commas (0–100).");
  if (!isDay(field.date) || field.date > today) problems.push("Enter a valid test date through today.");
  if (!isDay(field.validThrough) || field.validThrough < today || field.validThrough < field.date)
    problems.push("Confirm when the test evidence needs renewal. Retest expired sites.");
  if (!field.report.trim()) problems.push("Identify the tester, method and report.");
  if (!field.reviewed) problems.push("Confirm professional review of the base and site constraints.");
  if (factor === null || factor < 1 || factor > 20) problems.push("Use a safety factor of 1–20.");
  if (!bottom || bottom > 100) problems.push("Enter the effective bottom area as a positive percentage up to 100.");
  const active = d[`${c}Pct`] > 0;
  const rate = active && !problems.length ? Math.min(5, minimum! / factor!) : 0;
  const effective = rate * ((bottom ?? 0) / 100);
  const depth = d[`${c}Depth`];
  const goalHours = PRACTICE[c].drawdownHours;
  const needed = bottom && bottom <= 100 && factor && factor >= 1 && factor <= 20 ? (depth / goalHours / (bottom / 100)) * factor : null;
  return {
    id: c,
    active,
    minimum,
    problems,
    rate,
    effective,
    goalHours,
    // Required test floor is rounded UP. It is a proposed acceptance criterion.
    target: needed !== null && needed / factor! <= 5 ? Math.ceil(needed * 1000) / 1000 : null,
    drawdownHours: effective > 0 ? depth / effective : null,
  };
}

export type Credit = ReturnType<typeof credit>;
export type Guarantee = {
  status: "none" | "incomplete" | "future" | "expired" | "unverified" | "below" | "supported";
  reason: string;
};
export const GUARANTEE_LABEL = {
  none: "No guarantee recorded",
  incomplete: "Agreement incomplete",
  future: "Term has not started",
  expired: "Reported term expired",
  unverified: "Field verification due",
  below: "Test below promised rate",
  supported: "Tests meet reported rate",
};

/** Check an external instrument's reported terms. Nothing here issues a
 * warranty, authenticates a document or credits its value as hydrologic data. */
function compareAgreement(e: Evidence, active: Credit[], today: string): Guarantee {
  const a = e.agreement;
  const floor = decimal(a.minimum);
  if (!Object.values(a).some(Boolean))
    return { status: "none", reason: "A provider must execute a written guarantee. A model or test alone cannot bind anyone." };
  if (
    !a.provider.trim() ||
    !a.document.trim() ||
    !a.conditions.trim() ||
    !a.remedy.trim() ||
    !floor ||
    floor > 100 ||
    !isDay(a.start) ||
    !isDay(a.end) ||
    a.start > a.end ||
    !a.signed
  )
    return {
      status: "incomplete",
      reason: "Record the provider, signed document, valid dates, positive minimum up to 100 in/h, conditions and remedy for this layout.",
    };
  if (a.start > today) return { status: "future", reason: "The reported start date is in the future." };
  if (a.end < today) return { status: "expired", reason: "Obtain renewed terms from the provider before relying on the document." };
  const short = active.filter(
    (x) => x.minimum !== null && x.minimum < floor && e[x.id].asBuilt && isDay(e[x.id].date) && e[x.id].date >= a.start && e[x.id].date <= today
  );
  if (short.length)
    return {
      status: "below",
      reason: `${short.map((x) => LABEL[x.id]).join(" and ")} tested below ${floor} in/h. Review the remedy and arrange a retest.`,
    };
  if (!active.length || active.some((x) => x.problems.length || !e[x.id].asBuilt || e[x.id].date < a.start))
    return { status: "unverified", reason: "Provide current, reviewed as-built tests during the stated term for every installed treatment." };
  const belowTarget = active.some((x) => x.target === null || floor < x.target);
  return {
    status: "supported",
    reason: `The slowest reported test on each base meets ${floor} in/h. ${
      belowTarget
        ? "That contract minimum is insufficient for the modeled full-storage drawdown goal."
        : "Check ongoing maintenance and retest conditions with the provider."
    }`,
  };
}

export function assessInfiltration(d: Design, e: Evidence, today: string) {
  if (!isDay(today)) throw new Error("Invalid review date.");
  const cells = CELLS.map((c) => credit(d, c, e[c], today));
  const rates = { garden: cells[0].effective, paving: cells[1].effective };
  const guarantee = compareAgreement(
    e,
    cells.filter((c) => c.active),
    today
  );
  return { cells, rates, guarantee };
}
export type Assessment = ReturnType<typeof assessInfiltration>;
