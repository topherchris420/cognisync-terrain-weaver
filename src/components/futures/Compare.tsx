import { Fragment } from "react";
import { DOMAINS, evaluate, GATE_MAX_FT, GATE_MIN_FT, normalizePlan, type DomainId, type FuturePlan, type Indicator, type Range, type Stress } from "@/lib/futures/model";
import { STANDING, standingOf, type Claim } from "@/lib/futures/evidence";
import type { Choice } from "@/lib/futures/link";
import type { FuturesBaseline } from "@/lib/futures/types";
import { rangeText, sameText, valueText } from "@/lib/futures/wording";
import { StandingMark } from "./Ledger";

export interface Lane {
  id: Choice;
  name: string;
  plan: FuturePlan;
}

const span = (range: Range, max: number) => ({ left: `${(100 * range.low) / max}%`, width: `${(100 * (range.high - range.low)) / max}%` });

function Bar({ indicator }: { indicator: Indicator }) {
  const exact = indicator.high - indicator.low < indicator.max * 0.006;
  return (
    <span className="fl-bar" aria-hidden="true">
      <i className="fl-today" style={span(indicator.today, indicator.max)} />
      {indicator.ifItFails && <i className="fl-fails" style={span(indicator.ifItFails, indicator.max)} />}
      <i className={exact ? "fl-point" : "fl-range"} style={exact ? { left: `${(100 * indicator.high) / indicator.max}%` } : span(indicator, indicator.max)} />
    </span>
  );
}

function IndicatorTable({ rows, lanes, choice, claim }: { rows: Indicator[]; lanes: Lane[]; choice: Choice; claim: Claim }) {
  const [first] = rows;
  const standing = standingOf(claim.findings);
  const wanted = first.wanted === null ? "More or less? That depends who you ask" : first.wanted === "more" ? "More is usually wanted" : "Less is usually wanted";
  return (
    <div className="fl-indicator">
      <table>
        <caption>
          <span className="fl-indicator-name">{first.label}</span>
          <span className="fl-wanted">{wanted}</span>
        </caption>
        <thead className="sr-only">
          <tr><th scope="col">Future</th><th scope="col">Chart</th><th scope="col">Value</th></tr>
        </thead>
        <tbody>
          <tr className="fl-row-today">
            <th scope="row">Today</th>
            <td className="fl-cell-bar"><span className="fl-bar" aria-hidden="true"><i className="fl-today" style={span(first.today, first.max)} /></span></td>
            <td>{rangeText(first.today, first.unit)}</td>
          </tr>
          {lanes.map((lane, i) => (
            <tr key={lane.id} data-chosen={lane.id === choice || undefined}>
              <th scope="row">{lane.name}</th>
              <td className="fl-cell-bar"><Bar indicator={rows[i]} /></td>
              <td data-same={sameText(rows[i]) ? true : undefined}>{sameText(rows[i]) ?? valueText(rows[i])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fl-why">{first.why}</p>
      <a className="fl-standing" href={`#claim-${claim.id}`}>
        <StandingMark standing={standing} /> {STANDING[standing].label}: {claim.statement}
      </a>
    </div>
  );
}

export function Compare({ baseline, lanes, choice, stress, claims }: { baseline: FuturesBaseline; lanes: Lane[]; choice: Choice; stress: Stress; claims: Claim[] }) {
  const results = lanes.map((lane) => evaluate(baseline, lane.plan, stress));
  const claimOf = new Map(claims.map((c) => [c.id, c]));
  return (
    <div className="fl-domains">
      {(Object.keys(DOMAINS) as DomainId[]).map((domain) => (
        <section key={domain} aria-labelledby={`domain-${domain}`}>
          <h3 id={`domain-${domain}`}>{DOMAINS[domain]}</h3>
          <div className="fl-indicators">
            {results[0].map((indicator, i) => indicator.domain === domain && (
              <Fragment key={indicator.id}>
                <IndicatorTable rows={results.map((r) => r[i])} lanes={lanes} choice={choice} claim={claimOf.get(indicator.claimId)!} />
              </Fragment>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

interface SliderProps {
  id: string;
  label: string;
  value: number;
  text: string;
  min?: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

function Slider({ id, label, value, text, min = 0, max, step, onChange }: SliderProps) {
  return (
    <div className="fl-slider">
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{text}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

/** Eight things to change. Moving any of them makes the plan the visitor's own. */
export function PlanControls({ baseline, plan, from, onChange }: { baseline: FuturesBaseline; plan: FuturePlan; from: string; onChange: (plan: FuturePlan) => void }) {
  const set = (change: Partial<FuturePlan>) => onChange(normalizePlan({ ...plan, ...change }, baseline));
  const share = (key: keyof FuturePlan, label: string) => (
    <Slider id={`plan-${key}`} label={label} value={plan[key]} text={`${plan[key]}%`} max={100} step={5} onChange={(v) => set({ [key]: v })} />
  );
  const stations = baseline.access.cornersWithin400.length - 1;
  return (
    <form className="fl-plan" onSubmit={(e) => e.preventDefault()} aria-labelledby="plan-title">
      <h3 id="plan-title">Make your own</h3>
      <p>These start from {from}. Move one and a future called Yours joins the comparison. It is kept in this page’s address, nowhere else.</p>
      <fieldset>
        <legend>The curb</legend>
        {share("curbRainPct", "Rain gardens and trees")}
        {share("curbWalkPct", "Room to walk and sit")}
        <p className="fl-left">{100 - plan.curbRainPct - plan.curbWalkPct}% is left for loading, pickup and parking.</p>
      </fieldset>
      <fieldset>
        <legend>The roofs</legend>
        {share("roofGreenPct", "Planted")}
        {share("roofWhitePct", "Painted white")}
      </fieldset>
      <fieldset>
        <legend>Buildings, stations and shore</legend>
        {share("retrofitPct", "Office space retrofitted")}
        <Slider id="plan-stations" label="Stations made step-free" value={plan.stations} text={`${plan.stations} of ${stations}`} max={stations} step={1} onChange={(v) => set({ stations: v })} />
        {share("rampsPct", "Failing ramps rebuilt")}
        <Slider id="plan-gateFt" label="Harbor gate" value={plan.gateFt || GATE_MIN_FT - 1} text={plan.gateFt ? `${plan.gateFt} feet` : "None"} min={GATE_MIN_FT - 1} max={GATE_MAX_FT} step={1} onChange={(v) => set({ gateFt: v })} />
      </fieldset>
    </form>
  );
}
