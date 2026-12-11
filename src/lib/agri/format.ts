/**
 * Number formatting that refuses false precision. A screening model with
 * ±30 % uncertainty must not print "1,284.37 m³"; results are rounded to a
 * few significant figures and ranges are shown as ranges.
 */

export function roundSig(value: number, sig = 2): number {
  if (!Number.isFinite(value) || value === 0) return value;
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const factor = 10 ** (sig - 1 - magnitude);
  return Math.round(value * factor) / factor;
}

const grouping = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });

/** Rounded to `sig` significant figures, grouped, never in exponent form. */
export function formatSig(value: number, sig = 2): string {
  if (!Number.isFinite(value)) return "–";
  return grouping.format(roundSig(value, sig));
}

/** "1,200 (900–1,600)" style, or a single value when the range collapses. */
export function formatRange(range: { low: number; central: number; high: number }, sig = 2, unit = ""): string {
  const u = unit ? ` ${unit}` : "";
  const lo = formatSig(range.low, sig);
  const hi = formatSig(range.high, sig);
  const mid = formatSig(range.central, sig);
  if (lo === hi) return `${mid}${u}`;
  return `${mid}${u} (${lo}–${hi})`;
}

export function formatPercent(share: number, sig = 2): string {
  if (!Number.isFinite(share)) return "–";
  const pct = share * 100;
  if (Math.abs(pct) >= 99.5 && Math.abs(pct) < 100) return "over 99 %";
  if (Math.abs(pct) > 0 && Math.abs(pct) < 1) return "under 1 %";
  return `${formatSig(pct, sig)} %`;
}

export function formatUsd(value: number, sig = 2): string {
  if (!Number.isFinite(value)) return "–";
  const v = roundSig(value, sig);
  if (Math.abs(v) >= 1_000_000) return `$${formatSig(v / 1_000_000, sig)} million`;
  return `$${grouping.format(v)}`;
}

/** "$48,000 ($31,000–$97,000)". */
export function formatUsdRange(range: { low: number; central: number; high: number }, sig = 2): string {
  const lo = formatUsd(range.low, sig);
  const hi = formatUsd(range.high, sig);
  const mid = formatUsd(range.central, sig);
  return lo === hi ? mid : `${mid} (${lo}–${hi})`;
}
