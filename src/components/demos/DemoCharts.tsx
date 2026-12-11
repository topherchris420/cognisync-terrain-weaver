import { useMemo, useState, type ReactNode } from "react";
import { useWidth } from "./useDemo";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_START_DOY = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];

function doyOf(date: string) {
  const d = Date.parse(`${date}T00:00:00Z`);
  return Math.floor((d - Date.UTC(Number(date.slice(0, 4)), 0, 1)) / 86400000) + 1;
}

function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min || 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

export interface SeasonPoint {
  date: string;
  value: number;
  clearFraction: number;
}

export interface BandPoint {
  doy: number;
  p10: number;
  median: number;
  p90: number;
}

/**
 * One season of a field index against the usual range from the other years.
 * Observations are dots joined by a line; partly cloudy ones are hollow.
 */
export function SeasonChart({
  points,
  band,
  alerts,
  label,
  yDomain,
  fromDoy = 60,
  toDoy = 334,
}: {
  points: SeasonPoint[];
  band: BandPoint[];
  alerts: Array<{ start: string; end: string }>;
  label: string;
  yDomain: [number, number];
  fromDoy?: number;
  toDoy?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<SeasonPoint | null>(null);
  const height = 230;
  const m = { top: 14, right: 14, bottom: 26, left: 36 };
  const x = (doy: number) => m.left + ((doy - fromDoy) / (toDoy - fromDoy)) * (width - m.left - m.right);
  const y = (v: number) => m.top + (1 - (v - yDomain[0]) / (yDomain[1] - yDomain[0])) * (height - m.top - m.bottom);
  const shown = points.filter((p) => {
    const d = doyOf(p.date);
    return d >= fromDoy && d <= toDoy;
  });
  const clear = shown.filter((p) => p.clearFraction >= 0.8);
  const bandPath = band.length
    ? `M${band.map((b) => `${x(b.doy)},${y(b.p90)}`).join("L")}L${[...band]
        .reverse()
        .map((b) => `${x(b.doy)},${y(b.p10)}`)
        .join("L")}Z`
    : "";
  const medianPath = band.length ? `M${band.map((b) => `${x(b.doy)},${y(b.median)}`).join("L")}` : "";
  const linePath = clear.length ? `M${clear.map((p) => `${x(doyOf(p.date))},${y(p.value)}`).join("L")}` : "";
  const ticks = niceTicks(yDomain[0], yDomain[1], 4);

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left + m.left;
    let best: SeasonPoint | null = null;
    let dist = Infinity;
    for (const p of shown) {
      const d = Math.abs(x(doyOf(p.date)) - px);
      if (d < dist) {
        dist = d;
        best = p;
      }
    }
    setHover(dist < 30 ? best : null);
  };

  return (
    <div ref={ref} className="demo-chart">
      <svg width={width} height={height} role="img" aria-label={label}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} className="demo-grid" />
            <text x={m.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="demo-tick">
              {t.toFixed(1)}
            </text>
          </g>
        ))}
        {MONTH_START_DOY.map((d, i) =>
          d >= fromDoy && d <= toDoy ? (
            <text key={d} x={x(d + 14)} y={height - 8} textAnchor="middle" className="demo-tick">
              {MONTHS[i]}
            </text>
          ) : null
        )}
        {alerts.map((a) => (
          <rect key={a.start} x={x(doyOf(a.start)) - 4} width={Math.max(8, x(doyOf(a.end)) - x(doyOf(a.start)) + 8)} y={m.top} height={height - m.top - m.bottom} className="demo-alert-span" />
        ))}
        <path d={bandPath} className="demo-band" />
        <path d={medianPath} className="demo-band-median" />
        <path d={linePath} className="demo-line" />
        {shown.map((p) => (
          <circle key={p.date} cx={x(doyOf(p.date))} cy={y(p.value)} r={4.5} className={p.clearFraction >= 0.8 ? "demo-dot" : "demo-dot demo-dot--hollow"} />
        ))}
        {hover && (
          <line x1={x(doyOf(hover.date))} x2={x(doyOf(hover.date))} y1={m.top} y2={height - m.bottom} className="demo-crosshair" />
        )}
        <rect x={m.left} y={m.top} width={width - m.left - m.right} height={height - m.top - m.bottom} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
      </svg>
      {hover && (
        <div className="demo-tooltip" style={{ left: Math.min(width - 180, Math.max(0, x(doyOf(hover.date)) + 10)), top: 8 }}>
          <strong>{new Date(`${hover.date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</strong>
          <span>Field median {hover.value.toFixed(2)}</span>
          <span>{Math.round(hover.clearFraction * 100)} % of the field clear{hover.clearFraction < 0.8 ? " (not used by alerts)" : ""}</span>
        </div>
      )}
    </div>
  );
}

export interface SoilWaterDay {
  date: string;
  /** Water the vines can still use, rainfed, mm. */
  rainfed: number;
  /** The same with the chosen irrigation, mm; null when the choice is rainfed. */
  managed: number | null;
  rainMm: number;
  irrigationMm: number;
}

/**
 * Plant-available water in the root zone through the season. The shaded
 * floor is where the FAO-56 stress coefficient falls below 1: the vines have
 * used the easily available water and start to cut transpiration.
 */
export function SoilWaterChart({
  days,
  tawMm,
  thresholdMm,
  managedLabel,
  label,
}: {
  days: SoilWaterDay[];
  tawMm: number;
  thresholdMm: number;
  managedLabel: string;
  label: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const height = 230;
  const m = { top: 22, right: 104, bottom: 26, left: 40 };
  const max = Math.max(10, tawMm);
  const x = (i: number) => m.left + (i / Math.max(1, days.length - 1)) * (width - m.left - m.right);
  const y = (v: number) => m.top + (1 - v / max) * (height - m.top - m.bottom);
  const path = (f: (d: SoilWaterDay) => number | null) => {
    const pts = days.map((d, i) => [i, f(d)] as const).filter((p): p is readonly [number, number] => p[1] !== null);
    return pts.length ? `M${pts.map(([i, v]) => `${x(i)},${y(v)}`).join("L")}` : "";
  };
  const ticks = niceTicks(0, max, 4);
  const last = days[days.length - 1];
  const monthMarks = days.map((d, i) => ({ i, d })).filter(({ d }) => d.date.endsWith("-01"));
  // End labels: keep them at least 14 px apart.
  const endA = last ? y(last.rainfed) : 0;
  let endB = last && last.managed !== null ? y(last.managed) : null;
  let endAAdj = endA;
  if (endB !== null && Math.abs(endB - endA) < 14) {
    const mid = (endA + endB) / 2;
    const up = endB < endA;
    endB = mid + (up ? -7 : 7);
    endAAdj = mid + (up ? 7 : -7);
  }
  const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <div ref={ref} className="demo-chart">
      <svg width={width} height={height} role="img" aria-label={label}>
        <rect x={m.left} y={y(thresholdMm)} width={Math.max(0, width - m.left - m.right)} height={Math.max(0, y(0) - y(thresholdMm))} className="demo-stress-zone" />
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} className="demo-grid" />
            <text x={m.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="demo-tick">
              {t}
            </text>
          </g>
        ))}
        <text x={m.left} y={10} className="demo-tick demo-axis-name">
          mm of water the vines can use
        </text>
        <line x1={m.left} x2={width - m.right} y1={y(thresholdMm)} y2={y(thresholdMm)} className="demo-reference" />
        <text x={m.left + 6} y={y(thresholdMm) + 14} className="demo-tick">
          below this line, vines are short of water
        </text>
        {monthMarks.map(({ i, d }) => (
          <text key={d.date} x={x(i)} y={height - 8} textAnchor="start" className="demo-tick">
            {MONTHS[Number(d.date.slice(5, 7)) - 1]}
          </text>
        ))}
        <path d={path((d) => d.rainfed)} className="demo-line demo-line--water" />
        <path d={path((d) => d.managed)} className="demo-line demo-line--revision" />
        {last && (
          <>
            <circle cx={x(days.length - 1)} cy={endA} r={4.5} className="demo-dot demo-dot--water" />
            <text x={x(days.length - 1) + 9} y={endAAdj} dy="0.32em" className="demo-end-label">
              Rainfed
            </text>
            {last.managed !== null && endB !== null && (
              <>
                <circle cx={x(days.length - 1)} cy={y(last.managed)} r={4.5} className="demo-dot demo-dot--revision" />
                <text x={x(days.length - 1) + 9} y={endB} dy="0.32em" className="demo-end-label">
                  {managedLabel}
                </text>
              </>
            )}
          </>
        )}
        {hover !== null && days[hover] && <line x1={x(hover)} x2={x(hover)} y1={m.top} y2={height - m.bottom} className="demo-crosshair" />}
        <rect
          x={m.left}
          y={m.top}
          width={Math.max(0, width - m.left - m.right)}
          height={height - m.top - m.bottom}
          fill="transparent"
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const t = (e.clientX - rect.left) / rect.width;
            setHover(Math.max(0, Math.min(days.length - 1, Math.round(t * (days.length - 1)))));
          }}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hover !== null && days[hover] && (
        <div className="demo-tooltip" style={{ left: Math.min(width - 200, Math.max(0, x(hover) + 10)), top: 8 }}>
          <strong>{fmtDay(days[hover].date)}</strong>
          <span>Rainfed: {Math.round(days[hover].rainfed)} mm usable</span>
          {days[hover].managed !== null && (
            <span>
              {managedLabel}: {Math.round(days[hover].managed!)} mm usable
            </span>
          )}
          <span>Rain that day: {formatDayMm(days[hover].rainMm)}</span>
          {days[hover].managed !== null && days[hover].irrigationMm > 0 && <span>Irrigation that day: {formatDayMm(days[hover].irrigationMm)}</span>}
        </div>
      )}
    </div>
  );
}

function formatDayMm(v: number): string {
  if (v <= 0) return "none";
  if (v < 1) return "under 1 mm";
  return `${Math.round(v)} mm`;
}

export interface RangeRow {
  id: string;
  label: ReactNode;
  low: number;
  central: number;
  high: number;
  valueLabel: string;
  emphasis?: boolean;
}

/**
 * Horizontal range bars: a thin bar to the central estimate and a whisker
 * across the plausible range. A dashed reference line marks the baseline.
 */
export function RangeBars({ rows, reference, max, label, axisLabel }: { rows: RangeRow[]; reference?: { value: number; label: string }; max?: number; label: string; axisLabel: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const labelW = Math.min(170, width * 0.38);
  const valueW = 66;
  const rowH = 38;
  const top = reference ? 22 : 8;
  const height = top + rows.length * rowH + 22;
  const hi = max ?? Math.max(reference?.value ?? 0, ...rows.map((r) => r.high)) * 1.05;
  const x = (v: number) => labelW + (Math.max(0, v) / hi) * (width - labelW - valueW - 8);
  const ticks = useMemo(() => niceTicks(0, hi, 4), [hi]);
  return (
    <div ref={ref} className="demo-chart">
      <svg width={width} height={height} role="img" aria-label={label}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={top - 4} y2={height - 20} className="demo-grid" />
            <text x={x(t)} y={height - 6} textAnchor="middle" className="demo-tick">
              {t}
            </text>
          </g>
        ))}
        <text x={labelW - 10} y={height - 6} textAnchor="end" className="demo-tick demo-axis-name">
          {axisLabel}
        </text>
        {rows.map((r, i) => {
          const cy = top + i * rowH + rowH / 2;
          return (
            <g key={r.id} className={r.emphasis ? "demo-range demo-range--on" : "demo-range"}>
              <foreignObject x={0} y={cy - rowH / 2} width={labelW - 10} height={rowH}>
                <div className="demo-range-label">{r.label}</div>
              </foreignObject>
              <rect x={labelW} y={cy - 6} width={Math.max(2, x(r.central) - labelW)} height={12} rx={4} className="demo-range-bar" />
              <line x1={x(r.low)} x2={x(r.high)} y1={cy} y2={cy} className="demo-whisker" />
              <line x1={x(r.low)} x2={x(r.low)} y1={cy - 7} y2={cy + 7} className="demo-whisker" />
              <line x1={x(r.high)} x2={x(r.high)} y1={cy - 7} y2={cy + 7} className="demo-whisker" />
              <text x={width - valueW + 2} y={cy} dy="0.32em" className="demo-range-value">
                {r.valueLabel}
              </text>
            </g>
          );
        })}
        {reference && (
          <g>
            <line x1={x(reference.value)} x2={x(reference.value)} y1={top - 6} y2={height - 20} className="demo-reference" />
            <text x={x(reference.value)} y={12} textAnchor="middle" className="demo-tick">
              {reference.label}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

/** Accessible table view behind a disclosure, so no number is gated on a chart. */
export function TableView({ caption, head, rows }: { caption: string; head: string[]; rows: Array<Array<ReactNode>> }) {
  return (
    <details className="demo-table">
      <summary>Show the numbers</summary>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
