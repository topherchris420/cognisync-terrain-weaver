import { z } from "zod";
import { decimal } from "./design";
import type { Comparison, Run } from "./route";

export const STORM_TEMPLATE = "minute,rain_in,observed_depth_in\r\n15,0.25,\r\n30,0.75,\r\n45,1,\r\n60,0.5,\r\n";
export const MAX_STORM_BYTES = 64 * 1024;

const row = z.tuple([z.int().min(1).max(1440), z.number().min(0).max(20), z.number().min(0).max(120).nullable()]);
export const stormSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(120),
    rows: z.array(row).min(1).max(1440),
  })
  .refine(
    ({ rows }) =>
      rows.every(([minute], i) => !i || minute > rows[i - 1][0]) &&
      (rows[rows.length - 1]?.[0] ?? 0) >= 5 &&
      rows.reduce((sum, [, rain]) => sum + rain, 0) <= 20 + 1e-9
  );
export type LocalStorm = z.infer<typeof stormSchema>;

/** Strict numeric format. Rain is an interval total, optional readings are
 * instantaneous at the end of the interval. A missing rain value is an error. */
export function parseStorm(text: string, name: string): LocalStorm {
  if (text.length > MAX_STORM_BYTES) throw new Error("Choose a storm CSV under 64 KB.");
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const withDepth = header === "minute,rain_in,observed_depth_in";
  if (!withDepth && header !== "minute,rain_in") throw new Error("Use the template headings minute,rain_in with optional observed_depth_in.");
  let previous = 0;
  const rows = lines.map((line, i): z.infer<typeof row> => {
    const cells = line.split(",").map((s) => s.trim());
    const error = (message: string) => new Error("Row " + (i + 2) + " · " + message);
    if (cells.length !== (withDepth ? 3 : 2)) throw error("Check the number of columns.");
    const minute = decimal(cells[0]);
    const rain = decimal(cells[1]);
    const depth = cells[2] ? decimal(cells[2]) : null;
    if (minute === null || !Number.isInteger(minute) || minute <= previous || minute > 1440)
      throw error("End minutes must increase from 1 through 1440.");
    if (rain === null || rain > 20) throw error("Enter rain in inches. Use 0 for a dry interval.");
    if (cells[2] && (depth === null || depth > 120)) throw error("Use a depth of 0–120 in or leave it blank.");
    previous = minute;
    return [minute, rain, depth];
  });
  const data = stormSchema.safeParse({ name: name.trim().slice(0, 120), rows });
  if (!data.success) throw new Error("Use 5–1,440 minutes and no more than 20 inches of total rain.");
  return data.data;
}

export function stormRain(storm: LocalStorm) {
  const rain: number[] = [];
  for (const [minute, depth] of storm.rows) {
    const count = minute - rain.length;
    rain.push(...Array<number>(count).fill(depth / count));
  }
  return rain;
}

/** A comparison against reported spot readings, never a calibration score.
 * Values at or after spill are censored. Keep them visible but exclude them
 * from error statistics because the model no longer tracks excess depth. */
export function observations(storm: LocalStorm | null, run: Run, crestIn: number) {
  const samples = [];
  let censored = false;
  let sum = 0,
    absolute = 0,
    count = 0;
  for (const [minute, , observed] of storm?.rows ?? []) {
    if (observed === null) continue;
    if (observed >= crestIn || (run.firstSpillMin !== null && minute >= run.firstSpillMin)) censored = true;
    const delta = run.series[minute].depthIn - observed;
    samples.push({ minute, observed, difference: censored ? null : delta });
    if (!censored) {
      sum += delta;
      absolute += Math.abs(delta);
      count++;
    }
  }
  return {
    samples,
    count,
    meanError: count ? sum / count : null,
    meanAbsolute: count ? absolute / count : null,
  };
}
export type Observations = ReturnType<typeof observations>;
export type StudyRuns = Comparison & { readings: Observations };
