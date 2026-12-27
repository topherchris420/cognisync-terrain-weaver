import { useId, useMemo, useState } from "react";
import type { Design } from "@/lib/drainage/design";
import type { Weather } from "@/lib/drainage/forecast";
import type { Run, Sample } from "@/lib/drainage/route";
import type { StudyRuns } from "@/lib/drainage/storm";
import { duration, moment, num, peak, rate } from "./display";

const atMinute = (run: Run, minute: number) => run.series[Math.min(run.series.length - 1, minute)];
const W = 720,
  H = 225;

export function FloodChart({
  comparison: { proposal, asphalt, readings },
  design,
  weather,
  paper = false,
}: {
  comparison: StudyRuns;
  design: Design;
  weather: Weather | null;
  paper?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const [selected, select] = useState<number | null>(null);
  const end = Math.ceil(proposal.durationMin * 1.5);
  const max = design.crestIn;
  const intensity = useMemo(() => {
    const values = proposal.series.slice(1, proposal.durationMin + 1).map((step, i) => (step.rainIn - proposal.series[i].rainIn) * 60);
    const peakRate = Math.max(...values);
    // Peak of each bin keeps a short burst visible in a 24-hour chart.
    const binSize = Math.ceil(values.length / 60);
    const bins = [];
    for (let t = 0; t < values.length; t += binSize) {
      const rate = Math.max(...values.slice(t, t + binSize));
      const height = peakRate ? (36 * rate) / peakRate : 0;
      bins.push({ t, height, minutes: Math.min(binSize, values.length - t) });
    }
    return { values, bins, peakRate };
  }, [proposal]);
  const x = (t: number) => (W * t) / end;
  const y = (depth: number) => H * (1 - depth / max);
  const curves = useMemo(() => {
    const path = (run: Run) =>
      Array.from({ length: end + 1 }, (_, t) => {
        const point = atMinute(run, t);
        return (t === 0 ? "M" : "L") + ((W * t) / end).toFixed(2) + " " + (H * (1 - point.depthIn / max)).toFixed(2);
      }).join("");
    return { current: path(proposal), reference: path(asphalt) };
  }, [proposal, asphalt, max, end]);
  const minute = Math.min(selected ?? (proposal.firstPondMin === null ? proposal.durationMin : proposal.peakMin), end);
  const slice = (run: Run): Sample => run.series[minute] ?? { ...atMinute(run, minute), inflowCfs: 0, pipeCfs: 0, spillCfs: 0 };
  const here = slice(proposal);
  const currentRate = intensity.values[minute - 1] ?? 0;
  const recorded = readings.samples.find((s) => s.minute === minute);
  const observation = recorded ? num(recorded.observed, 2) + " in observed" : "";
  const readout = `${moment(minute, weather)} · ${num(here.depthIn, 2)} in proposed, ${num(slice(asphalt).depthIn, 2)} in asphalt. Rain ${num(currentRate, 2)} inches per hour. ${rate(here.inflowCfs)} entering low point. ${observation}`;
  return (
    <figure className="dr-chart">
      <figcaption>
        <span className="dr-line">Proposed</span>
        <span className="dr-line dr-line-asphalt">Asphalt</span>
        <span className="dr-line dr-line-mark">Concern at {num(design.alertIn, 2)} in</span>
        {readings.samples.length > 0 && <span className="dr-reading">× Observed, capped at spill</span>}
      </figcaption>
      <div className="dr-rain">
        <svg
          viewBox={`0 0 ${W} 36`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Rainfall intensity. Peak ${num(intensity.peakRate, 2)} inches per hour.`}
        >
          {intensity.bins.map(({ t, height, minutes }) => (
            <rect key={t} x={x(t)} y={36 - height} width={x(minutes) * 0.88} height={height} />
          ))}
        </svg>
        <span>
          Peak rain
          <br />
          <b>{num(intensity.peakRate, 2)} in/h</b>
        </span>
      </div>
      <div className="dr-plot">
        <div className="dr-y" aria-hidden="true">
          {[1, 0.75, 0.5, 0.25, 0].map((f) => (
            <span key={f}>{num(f * max, 2)}</span>
          ))}
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Predicted ponding depth in inches through ${duration(end)}. Proposed peak ${peak(proposal)}, asphalt peak ${peak(asphalt)}. Depth is capped at the spill elevation.`}
          onPointerDown={(e) => {
            const bounds = e.currentTarget.getBoundingClientRect();
            select(Math.max(0, Math.round(((e.clientX - bounds.left) / bounds.width) * end)));
          }}
        >
          <defs>
            <linearGradient id={uid + "-fill"} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity=".5" />
              <stop offset="100%" stopColor="currentColor" stopOpacity=".06" />
            </linearGradient>
          </defs>
          <rect x={x(proposal.durationMin)} y={0} width={W - x(proposal.durationMin)} height={H} className="dr-dry" />
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <path key={f} className="dr-gridline" d={`M0 ${H * f}H${W}`} />
          ))}
          <line x1={x(proposal.durationMin)} x2={x(proposal.durationMin)} y1="0" y2={H} className="dr-gridline" />
          <path d={curves.current + `L${W} ${H}H0Z`} fill={`url(#${uid}-fill)`} />
          <path className="dr-guide" d={`M0 ${y(design.alertIn)}H${W}`} />
          <path className="dr-asphalt" d={curves.reference} />
          <path className="dr-proposal" d={curves.current} />
          {readings.samples.length > 0 && (
            <path
              className="dr-marks"
              d={readings.samples
                .map((s) => {
                  const cx = x(s.minute),
                    cy = y(Math.min(s.observed, max));
                  return `M${cx - 4} ${cy - 4}l8 8m-8 0l8 -8`;
                })
                .join("")}
            />
          )}
          {!paper && (
            <>
              <line x1={x(minute)} x2={x(minute)} y1="0" y2={H} className="dr-marker" />
              <circle cx={x(minute)} cy={y(here.depthIn)} r="5.5" className="dr-dot" />
            </>
          )}
        </svg>
        <div className="dr-x" aria-hidden="true">
          <span>0</span>
          <span>{duration(Math.round(end / 3))}</span>
          <span style={{ left: (100 * proposal.durationMin) / end + "%" }}>Rain ends · {duration(proposal.durationMin)}</span>
          <span>{duration(end)}</span>
        </div>
        {!paper && (
          <input
            aria-label="Inspect minute"
            aria-valuetext={readout}
            type="range"
            min="0"
            max={end}
            step="1"
            value={minute}
            onChange={(e) => select(e.target.valueAsNumber)}
          />
        )}
      </div>
      {!paper && (
        <div className="dr-probe">
          <b>{moment(minute, weather)}</b>
          <span>{num(here.depthIn, 2)} in proposed</span>
          <span>{num(slice(asphalt).depthIn, 2)} in asphalt</span>
          {recorded && <span>{observation}</span>}
          <span>{num(currentRate, 2)} in/h rain</span>
          <span>{rate(here.inflowCfs)} entering</span>
          {selected !== null && (
            <button type="button" onClick={() => select(null)}>
              Back to peak
            </button>
          )}
        </div>
      )}
    </figure>
  );
}
