import { z } from "zod";
import { MM_PER_INCH } from "@/lib/agri/runoff";
import type { LngLat } from "@/lib/agri/siteBrief";

export const NWS = "https://api.weather.gov";
const HOUR = 3600000;
const MAX_AGE = 12 * HOUR;
const gridSchema = z.object({
  properties: z.object({
    gridId: z.string().regex(/^[A-Z]{3}$/),
    gridX: z.int().min(0).max(9999),
    gridY: z.int().min(0).max(9999),
  }),
});
const precipitationSchema = z.object({
  properties: z.object({
    updateTime: z.iso.datetime({ offset: true }),
    quantitativePrecipitation: z.object({
      uom: z.literal("wmoUnit:mm"),
      values: z.array(z.object({ validTime: z.string(), value: z.number().nonnegative().nullable() })).max(1000),
    }),
  }),
});

export const weatherSchema = z
  .strictObject({
    grid: z.string().regex(/^[A-Z]{3}\/\d{1,4},\d{1,4}$/),
    issued: z.iso.datetime({ offset: true }),
    start: z.iso.datetime(),
    hourlyMm: z.array(z.number().nonnegative()).length(24),
  })
  .refine((w) => w.hourlyMm.reduce((a, b) => a + b, 0) <= 20 * MM_PER_INCH, "Forecast exceeds the supported 20 inches.");
export type Weather = z.infer<typeof weatherSchema>;

export function outOfDate(w: Weather, now: number) {
  return now - Date.parse(w.issued) > MAX_AGE || now >= Date.parse(w.start) + HOUR || Date.parse(w.issued) > now + 5 * 60000;
}

/** NWS QPF is a total over each valid interval, often six hours. Allocate by
 * duration, never multiply that total by the number of hours in the interval. */
export function readWeather(data: unknown, grid: string, now: number): Weather {
  const parsed = precipitationSchema.safeParse(data);
  if (!parsed.success) throw new Error("NWS did not return precipitation totals in millimetres.");
  const { updateTime, quantitativePrecipitation } = parsed.data.properties;
  const start = Math.ceil(now / HOUR) * HOUR;
  const hourlyMm = Array<number>(24).fill(0);
  const end = start + hourlyMm.length * HOUR;
  let cursor = start;
  for (const { validTime, value } of quantitativePrecipitation.values) {
    const [at, span, ...extra] = validTime.split("/");
    const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(span);
    const length = match ? (Number(match[1] ?? 0) * 24 + Number(match[2] ?? 0) + Number(match[3] ?? 0) / 60) * HOUR : 0;
    if (extra.length || !z.iso.datetime({ offset: true }).safeParse(at).success || length <= 0 || length > 14 * 24 * HOUR)
      throw new Error("NWS returned an unreadable rain interval.");
    const from = Date.parse(at);
    const to = from + length;
    if (from >= end || to <= start) continue;
    if (Math.max(start, from) !== cursor || value === null)
      throw new Error("NWS rain intervals are incomplete or overlap. No missing rain was treated as zero.");
    for (let i = 0; i < hourlyMm.length; i++) {
      const hour = start + i * HOUR;
      const overlap = Math.max(0, Math.min(hour + HOUR, to) - Math.max(hour, from));
      hourlyMm[i] += (value * overlap) / length;
    }
    cursor = Math.min(end, to);
  }
  if (cursor !== end) throw new Error("NWS does not cover a full 24 hours.");
  const weather = weatherSchema.safeParse({ grid, issued: updateTime, start: new Date(start).toISOString(), hourlyMm });
  if (!weather.success) throw new Error("The forecast is outside this model’s range.");
  if (outOfDate(weather.data, now)) throw new Error("NWS returned an outdated forecast or a future issue time.");
  return weather.data;
}

export const weatherRain = (w: Weather) => w.hourlyMm.flatMap((n) => Array<number>(60).fill(n / MM_PER_INCH / 60));

/** Explicit visitor action only. Never forward the outline, notes, name or the page URL. */
export async function fetchWeather([lng, lat]: LngLat, signal: AbortSignal): Promise<Weather> {
  const get = async (path: string): Promise<unknown> => {
    const response = await fetch(NWS + path, {
      signal,
      headers: { Accept: "application/geo+json" },
      referrerPolicy: "no-referrer",
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`NWS returned HTTP ${response.status}. Try again or enter a storm.`);
    return response.json();
  };
  const loc = gridSchema.safeParse(await get(`/points/${lat.toFixed(4)},${lng.toFixed(4)}`));
  if (!loc.success) throw new Error("No NWS grid was available for this location.");
  const { gridId, gridX, gridY } = loc.data.properties;
  const grid = `${gridId}/${gridX},${gridY}`;
  return readWeather(await get("/gridpoints/" + grid), grid, Date.now());
}
