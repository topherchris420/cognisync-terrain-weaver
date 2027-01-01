import { useEffect, useMemo, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion";
import { expectedFalseAlarms, fold, noiseLineFrom, PETALS, phaseOf, plateColumn, redNoise, SERIES, SERIES_ORDER, type LeadLagCell, type PatternsFile, type SeriesId } from "@/lib/futures/patterns";
import { PUBLICATIONS } from "@/lib/futures/publications";
import { mean, std } from "@/lib/futures/drr";

const SIZE = 720;
const MIN_DAYS = 2;
const MAX_DAYS = 400;
const STEPS = 1000;
/** Equal turns of the dial are equal ratios, so a week and a year are both easy to reach. */
const toDays = (step: number) => MIN_DAYS * (MAX_DAYS / MIN_DAYS) ** (step / STEPS);
const toStep = (days: number) => Math.round((STEPS * Math.log(days / MIN_DAYS)) / Math.log(MAX_DAYS / MIN_DAYS));
const PRESETS: Array<{ days: number; label: string }> = [
  { days: 7, label: "A week" },
  { days: 14.77, label: "Full moon to new moon" },
  { days: 365.25, label: "A year" },
];

const RADIUS = { base: 0.55, perSd: 0.18, min: 0.1, max: 0.96 };
const radiusOf = (z: number) => Math.min(RADIUS.max, Math.max(RADIUS.min, RADIUS.base + RADIUS.perSd * z));
const scatter = (i: number, k: number) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** One grain for each day: the angle is how far through the cycle it fell, the distance out is how high the record was. */
function grains(values: Float64Array, period: number): Float32Array {
  const mu = mean(values);
  const sd = std(values, mu) || 1;
  const out = new Float32Array(values.length * 2);
  for (let t = 0; t < values.length; t += 1) {
    const { whole, phase } = phaseOf(t, period);
    const width = Math.min(1, 1 / period);
    const angle = (((whole % PETALS) + Math.min(0.999, phase + width * scatter(t, 1))) / PETALS) * Math.PI * 2 - Math.PI / 2;
    const r = radiusOf((values[t] - mu) / sd) + (scatter(t, 2) - 0.5) * 0.022;
    out[t * 2] = Math.cos(angle) * r;
    out[t * 2 + 1] = Math.sin(angle) * r;
  }
  return out;
}

function drawPlate(ctx: CanvasRenderingContext2D, at: Float32Array, petals: number[][] | null) {
  const half = SIZE / 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.setTransform(half, 0, 0, half, half, half);
  ctx.strokeStyle = "rgba(234, 220, 198, 0.16)";
  ctx.lineWidth = 0.003;
  for (let k = 0; k < PETALS; k += 1) {
    const a = (k / PETALS) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 0.06, Math.sin(a) * 0.06);
    ctx.lineTo(Math.cos(a) * 0.98, Math.sin(a) * 0.98);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(240, 180, 84, 0.72)";
  const g = 0.0068;
  for (let i = 0; i < at.length; i += 2) ctx.fillRect(at[i] - g / 2, at[i + 1] - g / 2, g, g);
  if (!petals) return;
  // Dots are the averages. The line only joins them, petal to petal, all the way round.
  const points = petals.flatMap((petal, k) =>
    petal.map((z, b): [number, number] => {
      const a = ((k + (b + 0.5) / petal.length) / PETALS) * Math.PI * 2 - Math.PI / 2;
      return [Math.cos(a) * radiusOf(z), Math.sin(a) * radiusOf(z)];
    }),
  );
  const n = points.length;
  const p = (i: number) => points[(i + n) % n];
  ctx.strokeStyle = "#fff2d6";
  ctx.lineWidth = 0.009;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(...p(0));
  for (let i = 0; i < n; i += 1) {
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    ctx.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  ctx.stroke();
  ctx.fillStyle = "#fff2d6";
  for (const [x, y] of points) {
    ctx.beginPath();
    ctx.arc(x, y, 0.0115, 0, Math.PI * 2);
    ctx.fill();
  }
}

const daysText = (days: number) => (Number.isInteger(days) ? `${days} days` : `${days.toFixed(days < 30 ? 2 : 1)} days`);
const percent = (share: number) => `${(100 * share).toFixed(share < 0.1 ? 1 : 0)}%`;

function Plate({ file }: { file: PatternsFile }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef<Float32Array | null>(null);
  const still = usePrefersReducedMotion();
  const [series, setSeries] = useState<SeriesId>("complaints");
  const [days, setDays] = useState(7);
  const [tries, setTries] = useState<ReadonlySet<string>>(() => new Set(["complaints 7"]));

  const values = useMemo(() => plateColumn(file.series, series), [file, series]);
  const noise = useMemo(() => redNoise(values, 99, 11), [values]);
  const folded = useMemo(() => fold(values, days), [values, days]);
  const line = useMemo(() => noiseLineFrom(noise, days), [noise, days]);
  const target = useMemo(() => grains(values, days), [values, days]);
  const real = folded.explained > line;

  // A look counts once the dial has rested, not at every step on the way.
  useEffect(() => {
    const timer = window.setTimeout(() => setTries((now) => new Set(now).add(`${series} ${days}`)), 500);
    return () => window.clearTimeout(timer);
  }, [series, days]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const from = shown.current;
    if (still || !from) {
      shown.current = target;
      drawPlate(ctx, target, folded.petals);
      return;
    }
    const start = performance.now();
    const at = new Float32Array(target.length);
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 520);
      const k = 1 - (1 - t) ** 3;
      for (let i = 0; i < at.length; i += 1) at[i] = from[i] + (target[i] - from[i]) * k;
      shown.current = at;
      drawPlate(ctx, at, t === 1 ? folded.petals : null);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, folded, still]);

  const expected = expectedFalseAlarms(tries.size);
  const verdict = real
    ? `Stronger than chance at this length. Six separate sets of days ${folded.agreement > 0.6 ? "tell the same story" : folded.agreement > 0.25 ? "partly agree" : "do not agree with each other, so be careful"}.`
    : "No stronger than chance. The shape you see is what random days look like.";

  return (
    <div className="fl-bench">
      <div className="fl-plate">
        <canvas ref={canvas} width={SIZE} height={SIZE} role="img" aria-label={`${SERIES[series].label}, folded every ${daysText(days)}. ${verdict}`} />
      </div>
      <div className="fl-dial">
        <fieldset className="fl-filter">
          <legend>Record</legend>
          {SERIES_ORDER.map((id) => (
            <label key={id}>
              <input type="radio" name="series" checked={series === id} onChange={() => setSeries(id)} />
              <span>{SERIES[id].short}</span>
            </label>
          ))}
        </fieldset>
        <p className="fl-series">{SERIES[series].label}, {file.days.toLocaleString("en-US")} days from January 2010.</p>
        <div className="fl-slider">
          <label htmlFor="fold-days">Fold every</label>
          <output htmlFor="fold-days">{daysText(days)}</output>
          <input id="fold-days" type="range" min={0} max={STEPS} step={1} value={toStep(days)} aria-valuetext={daysText(days)} onChange={(e) => setDays(Number(toDays(Number(e.target.value)).toFixed(2)))} />
        </div>
        <div className="fl-presets">
          {PRESETS.map((p) => (
            <button key={p.days} type="button" className="fl-button" aria-pressed={days === p.days} onClick={() => setDays(p.days)}>{p.label}</button>
          ))}
        </div>
        <div className="fl-verdict" role="status">
          <p className="fl-verdict-line">{verdict}</p>
          <p>Place in the cycle accounts for {percent(folded.explained)} of the ups and downs. In 95 of 100 random records with the same day-to-day memory, it accounts for {percent(line)} or less.</p>
        </div>
        <p className="fl-tries">You have looked {tries.size === 1 ? "once" : `${tries.size} times`}. Luck alone makes about one look in 20 seem stronger than chance{tries.size >= 20 ? `, so expect about ${Math.round(expected)} false finds by now` : ""}.</p>
      </div>
    </div>
  );
}

const chanceText = (cell: LeadLagCell, floor: number) => (cell.chance <= floor + 1e-9 ? `chance ${floor} or less` : `chance ${cell.chance}`);

function LeadLagTable({ file }: { file: PatternsFile }) {
  const { alpha, shuffles, maxLagDays } = file.settings;
  const floor = 1 / (shuffles + 1);
  const cell = (c: LeadLagCell) =>
    c.chance <= alpha ? (
      <td><strong>{c.days} {c.days === 1 ? "day" : "days"} later</strong><span>strength {c.strength.toFixed(2)}, {chanceText(c, floor)}</span></td>
    ) : (
      <td data-same><strong>Nothing clear</strong><span>{chanceText(c, floor)}</span></td>
    );
  return (
    <div className="fl-scroll" tabIndex={0} role="region" aria-label="Which record tends to move first">
      <table className="fl-leadlag">
        <caption>Which record tends to move first, looking up to {maxLagDays} days ahead</caption>
        <thead>
          <tr><th scope="col">When this moves, then this</th><th scope="col">Simple method</th><th scope="col">With each record’s own memory removed</th></tr>
        </thead>
        <tbody>
          {file.leadLag.map((pair) => (
            <tr key={`${pair.from}-${pair.to}`}>
              <th scope="row">{SERIES[pair.from].short}, then {SERIES[pair.to].short.toLowerCase()}</th>
              {cell(pair.lagged)}
              {cell(pair.whitened)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PatternBench({ file }: { file: PatternsFile }) {
  const same = (a: SeriesId, b: SeriesId) => file.sameDay.find((p) => p.a === a && p.b === b)!.r.toFixed(2);
  const { controls } = file;
  return (
    <>
      <Plate file={file} />
      <div className="fl-first">
        <div>
          <h3>What tends to come first</h3>
          <p>The plainest finding needs no special method: complaints and rain rise on the same day (correlation {same("complaints", "rain")}). The table looks only at later days, so it cannot see that.</p>
          <p>The simple method also claims that complaints come before rain. They don’t cause it. That row is what a false lead looks like, and it goes away once each record’s own memory is removed.</p>
          <p>Coming first is not causing. Nothing here changes a number in any future.</p>
        </div>
        <LeadLagTable file={file} />
      </div>
      <div className="fl-controls-test">
        <h3>Tried on made-up records first</h3>
        <p>
          We hid a {controls.plantedLag}-day delay in {controls.runs} sets of made-up records. The simple method found it in {controls.planted.lagged} and the stricter one in {controls.planted.whitened}. In {controls.runs} sets with nothing hidden, they raised a false alarm {controls.empty.lagged} times and {controls.empty.whitened === 1 ? "once" : `${controls.empty.whitened} times`}.
        </p>
        <p>
          The methods follow <a href="https://github.com/topherchris420/dynamic-resonance-rooting">Dynamic Resonance Rooting</a>, checked against its Python code. Its “depth” score is left out, because <a href={PUBLICATIONS["drr-limits"].url}>its own notes</a> say depth is not a test.
        </p>
      </div>
    </>
  );
}
