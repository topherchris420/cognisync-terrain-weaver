/** The one place the lab shows. Changing it means refetching and recompiling. */
export const FUTURES_PLACE = {
  nta: "MN0101",
  name: "Financial District–Battery Park City",
  substrateLabel: "nyc-lower-manhattan-2026-10",
} as const;

/** Daily records used by the pattern bench. The end is a closed half-year, not "now". */
export const FUTURES_SERIES_START = "2010-01-01";
export const FUTURES_SERIES_END = "2026-06-30";
