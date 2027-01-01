import type { Dispatch } from "react";
import { GATE_MAX_FT, GATE_MIN_FT, normalizePlan, type FuturePlan, type Indicator, type IndicatorId } from "@/lib/futures/model";
import type { LabAction, LabSession } from "@/lib/futures/session";
import type { FuturesBaseline } from "@/lib/futures/types";
import { valueText } from "@/lib/futures/wording";

/** The measure each slider acts on first. Some changes, such as ramps, are not drawn on the model. */
const ACTS_ON: Record<keyof FuturePlan, IndicatorId> = {
  curbRainPct: "rain-kept",
  curbWalkPct: "walking",
  roofGreenPct: "planted",
  roofWhitePct: "cooler-roof",
  retrofitPct: "energy",
  stations: "step-free",
  rampsPct: "ramps",
  gateFt: "below-water",
};

interface SliderProps {
  id: string;
  label: string;
  value: number;
  text: string;
  effect: string;
  min?: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  onGrab: () => void;
}

function Slider({ id, label, value, text, effect, min = 0, max, step, onChange, onGrab }: SliderProps) {
  return (
    <div className="fl-slider">
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{text}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} aria-describedby={`${id}-effect`} onPointerDown={onGrab} onBlur={onGrab} onChange={(e) => onChange(Number(e.target.value))} />
      <p id={`${id}-effect`} className="fl-effect">{effect}</p>
    </div>
  );
}

interface Props {
  baseline: FuturesBaseline;
  session: LabSession;
  /** What the sliders show: the plan of whichever future is on the table. */
  plan: FuturePlan;
  name: string;
  indicators: Indicator[];
  dispatch: Dispatch<LabAction>;
  onClose: () => void;
}

/** Eight things to change, beside the model they change. Moving any of them makes the plan the visitor's own. */
export function PlanPanel({ baseline, session, plan, name, indicators, dispatch, onClose }: Props) {
  const { view, past, replaced } = session;
  const own = view.choice === "yours";
  const stations = baseline.access.cornersWithin400.length - 1;
  const slider = (key: keyof FuturePlan, label: string, rest: Partial<Pick<SliderProps, "value" | "text" | "min" | "max" | "step">> = {}) => {
    const acted = indicators.find((i) => i.id === ACTS_ON[key])!;
    return (
      <Slider
        id={`plan-${key}`}
        label={label}
        value={plan[key]}
        text={`${plan[key]}%`}
        max={100}
        step={5}
        effect={`${acted.short}: ${valueText(acted)}`}
        onGrab={() => dispatch({ type: "rest" })}
        onChange={(value) => dispatch({ type: "plan", key, plan: normalizePlan({ ...plan, [key]: value }, baseline) })}
        {...rest}
      />
    );
  };
  const about = replaced
    ? "This took the place of your earlier plan. Undo brings it back."
    : own
      ? "This is your plan. It is kept in this page’s address, nowhere else."
      : view.yours
        ? `Move a slider and a plan that starts from ${name} replaces yours. Undo brings yours back.`
        : `These start from ${name}. Move one, and a future called Yours joins the table and the comparison.`;
  const action = (label: string, able: boolean, type: "undo" | "startOver") => (
    // Not disabled outright: that would drop the keyboard focus of whoever just used it.
    <button type="button" className="fl-button" aria-disabled={!able} onClick={() => able && dispatch({ type })}>{label}</button>
  );
  return (
    <form id="plan-panel" className="fl-plan" onSubmit={(e) => e.preventDefault()} aria-labelledby="plan-title">
      <h2 id="plan-title">Make your own</h2>
      <p className="fl-plan-about" role="status">{about}</p>
      <div className="fl-plan-actions">
        {action("Undo", past.length > 0, "undo")}
        {action("Start over", view.yours !== null, "startOver")}
        <button type="button" className="fl-button" onClick={onClose}>Done</button>
      </div>
      <fieldset>
        <legend>The curb <span className="fl-left">{100 - plan.curbRainPct - plan.curbWalkPct}% left for loading and parking</span></legend>
        {slider("curbRainPct", "Rain gardens and trees")}
        {slider("curbWalkPct", "Room to walk and sit")}
      </fieldset>
      <fieldset>
        <legend>The roofs</legend>
        {slider("roofGreenPct", "Planted")}
        {slider("roofWhitePct", "Painted white")}
      </fieldset>
      <fieldset>
        <legend>Buildings, stations and shore</legend>
        {slider("retrofitPct", "Office space retrofitted")}
        {slider("stations", "Stations made step-free", { text: `${plan.stations} of ${stations}`, max: stations, step: 1 })}
        {slider("rampsPct", "Failing ramps rebuilt")}
        {slider("gateFt", "Harbor gate", { value: plan.gateFt || GATE_MIN_FT - 1, text: plan.gateFt ? `${plan.gateFt} feet` : "None", min: GATE_MIN_FT - 1, max: GATE_MAX_FT, step: 1 })}
      </fieldset>
    </form>
  );
}
