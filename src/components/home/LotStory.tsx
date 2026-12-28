import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AerialAssembly } from "./AerialAssembly";
import { Slider } from "@/components/demos/DemoKit";
import { useFixture } from "@/components/demos/useDemo";
import { PARKING_FIXTURE_URL, type ParkingData } from "@/lib/agri/fixtures";
import { compass, slopePercent } from "@/lib/agri/groundRecords";
import { besideArrow, lotPlan } from "@/lib/agri/lotPlan";
import { buildFieldBrief, formatArea, formatStormDepth, formatVolume, PARKING_FIELD_OPTIONS, readout, REFERENCE_SCENARIO, scenarioQuery, type FieldBrief, type FieldOptionId } from "@/lib/agri/parkingFieldBrief";
import { AERIAL_CREDIT, aerialFrame, footDeepSquare } from "@/lib/agri/queensAerial";

const FIELD = { edges: "edgesPct", permeable: "permeablePct" } as const;
/** Clear ground between the lot's low side and the square of water, metres. */
const GAP_M = 6;

/** The lot, drawn on its photograph. Each stage adds one thing; CSS does the drawing. */
function LotDrawing({ brief, option }: { brief: FieldBrief; option: FieldOptionId }) {
  const { site, baseline } = brief;
  const o = brief.options.find((x) => x.id === option)!;
  const plan = useMemo(() => lotPlan(site.ring, site.grade?.bearing ?? null), [site]);
  const frame = useMemo(() => aerialFrame(site.ring[0]), [site]);
  const points = plan.outline.map((p) => p.map((v) => v.toFixed(2)).join(",")).join(" ");
  const strip = plan.sideStrip(o.allocation.footprintShare);
  const band = plan.centralBand(o.allocation.footprintShare);
  const [today, left] = [footDeepSquare(baseline), footDeepSquare(o.central)];
  const low = plan.sideStrip(0);
  /** A point measured out from the low side, back on the map. */
  const off = (x: number, y: number) => {
    const a = (low.deg * Math.PI) / 180;
    return [low.cx + x * Math.cos(a) - y * Math.sin(a), low.cy + x * Math.sin(a) + y * Math.cos(a)];
  };
  const label = [today / 2 + 2, -today / 2 - 2].map((x) => off(x, -GAP_M - today / 2)).sort((a, b) => b[0] - a[0])[0];
  const square = (side: number) => ({ x: -side / 2, y: -GAP_M - today / 2 - side / 2, width: side, height: side });
  const reach = 200;
  return (
    <svg className="lot-photo-drawing" viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`} aria-hidden="true">
      <defs>
        <clipPath id="story-lot">
          <polygon points={points} />
        </clipPath>
        <pattern id="story-hatch" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0,0 V2.4" className="lot-photo-hatch" />
        </pattern>
      </defs>
      <polygon points={points} className="lot-photo-shade" />
      <g clipPath="url(#story-lot)" className="lot-photo-change">
        {option === "edges" ? (
          <rect x={strip.cx - reach} y={strip.cy - reach} width={2 * reach} height={reach + strip.depthM} transform={`rotate(${strip.deg} ${strip.cx} ${strip.cy})`} className="lot-photo-garden" />
        ) : (
          <rect x={band.cx - reach} y={band.cy - band.halfM} width={2 * reach} height={2 * band.halfM} transform={`rotate(${plan.axisDeg} ${band.cx} ${band.cy})`} className="lot-photo-paving" />
        )}
      </g>
      <polygon points={points} pathLength={1} className="lot-photo-outline" />
      <g className="lot-photo-corners">
        {plan.outline.slice(1).map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={0.9} style={{ transitionDelay: `${(900 * (i + 1)) / plan.outline.length}ms` }} />
        ))}
      </g>
      {site.grade?.bearing != null && site.grade.slope !== null && (
        <g className="lot-photo-fall" transform={`translate(${plan.centre[0]} ${plan.centre[1]})`}>
          <g transform={`rotate(${site.grade.bearing})`}>
            <path pathLength={1} d="M0,9 V-8.6" />
            <path pathLength={1} d="M-3,-5 L0,-9 L3,-5" />
          </g>
          <text {...besideArrow(site.grade.bearing, 4, 3.4, true)}>{slopePercent(site.grade.slope)}</text>
        </g>
      )}
      <g className="lot-photo-water">
        <g transform={`translate(${low.cx} ${low.cy}) rotate(${low.deg})`}>
          <rect {...square(today)} className="lot-photo-water-today" />
          <rect {...square(today)} className="lot-photo-water-left" style={{ transformOrigin: `0px ${-GAP_M - today / 2}px`, ["--left" as string]: left / today }} />
        </g>
        <text x={label[0]} y={label[1] - 0.3} className="lot-photo-volume">
          <tspan className="lot-photo-volume-today">{formatVolume(brief, baseline)} ft³</tspan>
          <tspan className="lot-photo-volume-left">{formatVolume(brief, o.central)} ft³</tspan>
        </text>
        <text x={label[0]} y={label[1] + 3} className="lot-photo-depth">
          drawn one foot deep
        </text>
      </g>
    </svg>
  );
}

/** The opening: a real lot, and the brief being drawn on it as you read. `children` is the first screen. */
export function LotStory({ children }: { children: ReactNode }) {
  const state = useFixture<ParkingData>(PARKING_FIXTURE_URL);
  const [option, setOption] = useState<FieldOptionId>("edges");
  const [scenario, setScenario] = useState(REFERENCE_SCENARIO);
  const [stage, setStage] = useState(0);
  const steps = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const result = useMemo(() => (state.status === "ready" ? buildFieldBrief(state.fixture, scenario) : null), [state, scenario]);
  const brief = result?.ok ? result.brief : null;
  const ready = brief !== null;

  // Whichever step holds the middle of the screen sets the drawing.
  useEffect(() => {
    if (!steps.current || typeof IntersectionObserver === "undefined") return;
    const list = [...steps.current.children];
    const watch = new IntersectionObserver(
      (entries) => {
        const here = entries.find((e) => e.isIntersecting);
        if (here) setStage(list.indexOf(here.target));
      },
      { rootMargin: "-50% 0px -50% 0px" }
    );
    list.forEach((s) => watch.observe(s));
    return () => watch.disconnect();
  }, [ready]);

  const o = PARKING_FIELD_OPTIONS.find((x) => x.id === option)!;
  const line = result ? readout(result, option) : undefined;
  const grade = brief?.site.grade;
  return (
    <div className="story" data-stage={stage}>
      <div className="story-photo">
        <div className="lot-photo">
          <picture>
            <source media="(max-width: 860px)" type="image/avif" srcSet="/images/queens-aerial-2016-phone.avif" />
            <source media="(max-width: 860px)" type="image/webp" srcSet="/images/queens-aerial-2016-phone.webp" />
            <source type="image/avif" srcSet="/images/queens-aerial-2016.avif" />
            <img ref={photo} src="/images/queens-aerial-2016.webp" alt="A city parking lot in Flushing, Queens, from above: bare asphalt, nearly full of cars." {...{ fetchpriority: "high" }} />
          </picture>
          {brief && <LotDrawing brief={brief} option={option} />}
        </div>
        <AerialAssembly photo={photo} first={first} />
        <p className="story-credit">
          Aerial: <a href={AERIAL_CREDIT.href}>{AERIAL_CREDIT.text}</a>, <a href={AERIAL_CREDIT.licenceHref}>{AERIAL_CREDIT.licence}</a>. Outline © OpenStreetMap contributors.
        </p>
      </div>
      <div className="story-steps" ref={steps}>
        <div className="story-step story-step--first" ref={first}>
          {children}
          {ready && <a className="story-scroll" href="#story-outline">See the Queens lot <span aria-hidden="true">↓</span></a>}
        </div>
        {brief && (
          <>
            <section className="story-step" aria-labelledby="story-outline">
              <div>
                <p className="home-kicker story-step-kicker">01 / The outline</p>
                <h2 id="story-outline">Outline the pavement</h2>
                <p>
                  This is a city lot in Flushing, Queens: <strong>{formatArea(brief.site.areaM2)}</strong> of asphalt inside its mapped outline. For yours, mark the corners on satellite imagery.
                </p>
              </div>
            </section>
            <section className="story-step" aria-labelledby="story-storm">
              <div>
                <p className="home-kicker story-step-kicker">02 / The storm</p>
                <h2 id="story-storm">Put a storm on it</h2>
                <p>
                  <strong>{formatStormDepth(brief.storm.mm)}</strong> of rain sends <strong>{formatVolume(brief, brief.baseline)} ft³</strong> off the lot. The blue square holds that much, one foot deep, to scale.
                </p>
                {grade?.slope != null && grade.bearing !== null && (
                  <p>
                    The arrow is the fall of the ground in lidar: {slopePercent(grade.slope)}, to the {compass(grade.bearing)}. For your lot, rain comes from the nearest NOAA gauge with a near-complete ten-year record, or you type a design storm.
                  </p>
                )}
              </div>
            </section>
            <section className="story-step" aria-labelledby="story-change">
              <div>
                <p className="home-kicker story-step-kicker">03 / The intervention</p>
                <h2 id="story-change">Change one thing</h2>
                <div className="story-options" role="radiogroup" aria-label="Retrofit">
                  {PARKING_FIELD_OPTIONS.map((x) => (
                    <label key={x.id}>
                      <input type="radio" name="story-option" checked={option === x.id} onChange={() => setOption(x.id)} />
                      <span>{x.label}</span>
                    </label>
                  ))}
                </div>
                <Slider
                  key={option}
                  id="story-share"
                  label={`${o.label}, share of the lot`}
                  value={scenario[FIELD[option]]}
                  min={o.minPct}
                  max={o.maxPct}
                  step={1}
                  format={(v) => `${v}%`}
                  onChange={(v) => setScenario((s) => ({ ...s, [FIELD[option]]: v }))}
                  hint={line}
                  valueText={`${scenario[FIELD[option]]}%. ${line}`}
                />
                <p className="story-open">
                  <Link to={`/demos/parking-lot/brief?${scenarioQuery(scenario)}`}>Open this brief</Link>
                </p>
                <p className="story-limit">Model estimates on a mapped outline. Not surveyed, not a design. Where the garden sits is a drawing convention.</p>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
