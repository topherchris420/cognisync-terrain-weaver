/** What is on the table, and the way back from each change to the visitor's own plan. */
import type { Choice, LabView } from "./link";
import type { FuturePlan, Stress } from "./model";

interface Step {
  choice: Choice;
  yours: FuturePlan | null;
  base: Choice;
}

export interface LabSession {
  view: LabView;
  /** The future the visitor's plan began from. */
  base: Choice;
  /** What each change to the plan replaced, oldest first. */
  past: Step[];
  /** The slider being moved. Its steps are one change. */
  moving: keyof FuturePlan | null;
  /** The last change took the place of an earlier plan. */
  replaced: boolean;
}

export type LabAction =
  | { type: "open"; view: LabView }
  | { type: "choose"; choice: Choice }
  | { type: "stress"; stress: Stress }
  | { type: "plan"; key: keyof FuturePlan; plan: FuturePlan }
  | { type: "rest" }
  | { type: "undo" }
  | { type: "startOver" };

const MAX_STEPS = 100;

export const openSession = (view: LabView): LabSession => ({ view, base: "today", past: [], moving: null, replaced: false });

const samePlan = (a: FuturePlan, b: FuturePlan) => (Object.keys(a) as Array<keyof FuturePlan>).every((key) => a[key] === b[key]);

export function reduce(session: LabSession, action: LabAction): LabSession {
  const { view, base, past, moving } = session;
  const withStep = () => [...past, { choice: view.choice, yours: view.yours, base }].slice(-MAX_STEPS);
  switch (action.type) {
    case "open":
      return openSession(action.view);
    case "choose":
      return { ...session, view: { ...view, choice: action.choice }, moving: null, replaced: false };
    case "stress":
      return { ...session, view: { ...view, stress: action.stress } };
    case "rest":
      return moving ? { ...session, moving: null } : session;
    case "plan": {
      const own = view.choice === "yours";
      if (own && view.yours && samePlan(view.yours, action.plan)) return session;
      const next = { ...view, choice: "yours" as const, yours: action.plan };
      if (own && moving === action.key) return { ...session, view: next };
      return { view: next, base: own ? base : view.choice, past: withStep(), moving: action.key, replaced: !own && view.yours !== null };
    }
    case "undo": {
      const last = past.at(-1);
      if (!last) return session;
      // A plan that comes back is shown, even if another future was on the table when it was replaced.
      return { view: { ...view, choice: last.yours ? "yours" : last.choice, yours: last.yours }, base: last.base, past: past.slice(0, -1), moving: null, replaced: false };
    }
    case "startOver":
      if (!view.yours) return session;
      return { view: { ...view, choice: base, yours: null }, base: "today", past: withStep(), moving: null, replaced: false };
  }
}
