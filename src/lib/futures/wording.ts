import { waterLevelFt, type FuturePlan, type Indicator, type Range, type Stress } from "./model";

const plain = (value: number, unit: Indicator["unit"]) => (unit === "%" ? String(Math.round(value)) : Math.round(value).toLocaleString("en-US"));

/** "42 to 79%", or one number when both ends round to the same thing. */
export function rangeText({ low, high }: Range, unit: Indicator["unit"]): string {
  const a = plain(low, unit);
  const b = plain(high, unit);
  const tail = unit === "%" ? "%" : unit === "GWh" ? " GWh" : "";
  return a === b ? `${a}${tail}` : `${a} to ${b}${tail}`;
}

/** What failing gates would bring, or null when they hold nothing back and failing changes nothing. */
function failText({ ifItFails, unit, ...held }: Indicator): string | null {
  const text = ifItFails && rangeText(ifItFails, unit);
  return text && text !== rangeText(held, unit) ? text : null;
}

/** The value as read beside a future's name, with what happens if its protection fails. */
export function valueText(indicator: Indicator): string {
  const text = rangeText(indicator, indicator.unit);
  const failed = failText(indicator);
  return failed ? `${text}, or ${failed} if the gates fail` : text;
}

/** When a future leaves this where it is today: exactly, or only after rounding. */
export function sameText(indicator: Indicator): string | null {
  if (failText(indicator) || rangeText(indicator, indicator.unit) !== rangeText(indicator.today, indicator.unit)) return null;
  return indicator.low === indicator.today.low && indicator.high === indicator.today.high ? "Same as today" : "About the same";
}

/** What a future moves from today, and what it leaves, both in the order the comparison uses. Nothing is ranked. */
export function moved(indicators: Indicator[]): { changed: Indicator[]; same: Indicator[]; close: Indicator[] } {
  return {
    changed: indicators.filter((i) => sameText(i) === null),
    same: indicators.filter((i) => sameText(i) === "Same as today"),
    close: indicators.filter((i) => sameText(i) === "About the same"),
  };
}

const feet = ([low, high]: [number, number]) => (low === high ? `${low.toFixed(1)} feet` : `${low.toFixed(1)} to ${high.toFixed(1)} feet`);

/** One or two sentences that say what the water on the table is doing, for people who cannot see it. */
export function waterSentence(plan: FuturePlan, stress: Stress, below: Indicator, total: number): string {
  const [low, high] = waterLevelFt(stress.sea);
  const open = below.ifItFails ?? below;
  const count = `${rangeText(open, "buildings")} of ${total} buildings`;
  const level = `The harbor stands at ${feet([low, high])}.`;
  if (plan.gateFt === 0 || stress.sea === "ordinary") return `${level} The recorded ground at ${count} is lower than that.`;
  if (plan.gateFt >= high) return `${level} A gate line ${plan.gateFt} feet high holds it back. If a gate fails, it reaches ${count}.`;
  if (plan.gateFt < low) return `${level} A gate line ${plan.gateFt} feet high is too low to hold it. It reaches ${count}.`;
  return `${level} A gate line ${plan.gateFt} feet high holds the low end of that but not the high end. Without it, the water reaches ${count}.`;
}
