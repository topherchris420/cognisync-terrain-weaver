/** The view in the address bar: which future, under which test. Anything odd falls back to today. */
import { FUTURES, normalizePlan, RAIN_TESTS, SEA_TESTS, TODAY_PLAN, type FutureId, type FuturePlan, type RainIn, type SeaId, type Stress } from "./model";
import type { FuturesBaseline } from "./types";

export type Choice = "today" | FutureId | "yours";

export interface LabView {
  choice: Choice;
  /** The visitor's own plan, once they have changed something. */
  yours: FuturePlan | null;
  stress: Stress;
}

export const DEFAULT_STRESS: Stress = { rainIn: 2.13, sea: "sandy-2050s" };

const PLAN_KEYS: Array<keyof FuturePlan> = ["curbRainPct", "curbWalkPct", "roofGreenPct", "roofWhitePct", "retrofitPct", "stations", "rampsPct", "gateFt"];

export function readView(params: URLSearchParams, baseline: FuturesBaseline): LabView {
  const sea = SEA_TESTS.find((t) => t.id === params.get("sea"))?.id ?? DEFAULT_STRESS.sea;
  const rainIn = RAIN_TESTS.find((t) => String(t.inches) === params.get("rain"))?.inches ?? DEFAULT_STRESS.rainIn;
  const own = params.get("plan");
  const parts = own?.split("-").map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : Number.NaN)) ?? [];
  const yours = parts.length === PLAN_KEYS.length && parts.every((n) => !Number.isNaN(n)) ? normalizePlan(Object.fromEntries(PLAN_KEYS.map((key, i) => [key, parts[i]])), baseline) : null;
  const wanted = params.get("future");
  const choice: Choice = wanted === "yours" ? (yours ? "yours" : "today") : (FUTURES.find((f) => f.id === wanted)?.id ?? "today");
  return { choice, yours, stress: { rainIn: rainIn as RainIn, sea: sea as SeaId } };
}

export function writeView({ choice, yours, stress }: LabView): URLSearchParams {
  const params = new URLSearchParams();
  if (choice !== "today") params.set("future", choice);
  if (yours) params.set("plan", PLAN_KEYS.map((key) => yours[key]).join("-"));
  if (stress.sea !== DEFAULT_STRESS.sea) params.set("sea", stress.sea);
  if (stress.rainIn !== DEFAULT_STRESS.rainIn) params.set("rain", String(stress.rainIn));
  return params;
}

export function planFor(choice: Choice, yours: FuturePlan | null, baseline: FuturesBaseline): FuturePlan {
  if (choice === "yours" && yours) return yours;
  return FUTURES.find((f) => f.id === choice)?.plan(baseline) ?? TODAY_PLAN;
}
