import register from "./decisions.json";

export interface Decision {
  id: string;
  question: string;
  /** What holds while it is open. */
  until: string;
  status: string;
  decidedBy: string | null;
  decidedOn: string | null;
  note: string | null;
}

export const DECISION_OWNER = register.owner;
export const DECISIONS: Decision[] = register.decisions;

/** Why an entry is not a valid decision, or null. Run as a test, so a half-filled one cannot merge. */
export function decisionProblem(d: Decision, owner = DECISION_OWNER): string | null {
  if (d.status === "open") return d.decidedBy || d.decidedOn || d.note ? "An open decision cannot carry an answer." : null;
  if (d.status !== "yes" && d.status !== "no") return `Status must be open, yes or no, not "${d.status}".`;
  if (d.decidedBy !== owner) return `Only ${owner} can close this.`;
  if (!d.decidedOn || !/^\d{4}-\d{2}-\d{2}$/.test(d.decidedOn) || Number.isNaN(Date.parse(d.decidedOn))) return "A closed decision needs its date.";
  if (!d.note?.trim()) return "A closed decision needs a reason.";
  return null;
}
