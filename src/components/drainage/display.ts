import { TR55_LOW_ACCURACY_RUNOFF_MM, curveNumberRunoffMm, MM_PER_INCH } from "@/lib/agri/runoff";
import { IMPERVIOUS_CN } from "@/lib/agri/gi";
import type { Design } from "@/lib/drainage/design";
import type { Run } from "@/lib/drainage/route";
import type { Weather } from "@/lib/drainage/forecast";

const numbers = [0, 1, 2, 3, 4, 5, 6].map((maximumFractionDigits) => new Intl.NumberFormat("en-US", { maximumFractionDigits }));
export const num = (v: number, decimals = 0) =>
  Math.abs(v) > 0 && Math.abs(v) < 0.5 * 10 ** -decimals ? `<${10 ** -decimals}` : numbers[decimals].format(v);
export const volume = (v: number) => num(v) + " ft³";
export const rate = (v: number) => num(v, 2) + " ft³/s";
export const area = (v: number) => num(v) + " ft²";
export const duration = (min: number) => (min < 60 ? min + " min" : Math.floor(min / 60) + " h" + (min % 60 ? " " + (min % 60) + " min" : ""));
export const instant = (date: string, min = 0) => new Date(Date.parse(date) + min * 60000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
export const moment = (min: number | null, w: Weather | null) => (min === null ? "Not reached" : w ? instant(w.start, min) : duration(min));
export const peak = (r: Run) => (r.firstSpillMin !== null ? "≥ " : "") + num(r.peakDepthIn, 2) + " in";
export const headline = (r: Run) =>
  r.firstSpillMin !== null
    ? "Spill elevation reached"
    : r.firstAlertMin !== null
      ? "Depth of concern reached"
      : r.firstPondMin !== null
        ? "Ponding below threshold"
        : "No ponding modeled";
export function outlook(r: Run, d: Design, w: Weather | null) {
  const onset =
    r.firstPondMin === null
      ? "The modeled outlet handles the surface flow."
      : r.firstPondMin === 0
        ? `The storm starts with ${num(d.standingIn, 2)} in of standing water. `
        : `Ponding begins at ${moment(r.firstPondMin, w)}. `;
  const exceed =
    r.firstSpillMin === null
      ? ""
      : `Water spills at ${moment(r.firstSpillMin, w)}. The model stops tracking depth above ${d.crestIn} in and cannot locate the spill downstream. `;
  const recovery =
    r.firstPondMin === null
      ? ""
      : r.clearMin === null
        ? "Water remains at the low point 72 hours after rain ends."
        : `The low point clears at ${moment(r.clearMin, w)}.`;
  return onset + exceed + recovery;
}
export const smallStorm = (r: Run) => r.rainIn > 0 && curveNumberRunoffMm(r.rainIn * MM_PER_INCH, IMPERVIOUS_CN) < TR55_LOW_ACCURACY_RUNOFF_MM;
export const LIMIT =
  "One assumed low point. No river, tide, sewer backflow or outside inflow. Unvalidated for this site. Use official warnings for safety decisions.";
export const CREDIT_LIMIT = "Mannahatta does not issue or authenticate guarantees. Only the signed provider document defines coverage.";
export const CODE_LIMIT = "Only the selected numeric requirements are checked. A permit decision requires review by the responsible authority.";
