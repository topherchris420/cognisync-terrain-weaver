import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { drainageLink } from "@/lib/drainage/links";
import { BriefMath } from "@/components/brief/BriefMath";
import { FieldMarkup, type MarkupStatus } from "@/components/brief/FieldMarkup";
import { Choice, Slider, Sources } from "@/components/demos/DemoKit";
import { ParkingFieldBrief } from "@/components/demos/ParkingFieldBrief";
import { UrbanDownload } from "@/components/city/UrbanDownload";
import { SaveToSites } from "@/components/sites/SaveToSites";
import { usePageTitle } from "@/hooks/use-page-title";
import type { FixtureProvenance } from "@/lib/agri/fixtures";
import { downloadMath } from "@/lib/agri/briefMath";
import { GI_PRACTICES } from "@/lib/agri/gi";
import {
  BASIS_LIMIT,
  FLUSHING_PARKING_RECORD,
  briefQuery,
  buildBrief,
  formatStormDepth,
  OWN_COST,
  OWN_STORM_IN,
  PARKING_FIELD_OPTIONS,
  readout,
  readScenario,
  readTyped,
  REFERENCE_SCENARIO,
  scenarioQuery,
  siteStorms,
  type BriefSite,
  type FieldOptionId,
  type FieldScenario,
  type SiteStormId,
  type StormId,
} from "@/lib/agri/parkingFieldBrief";
import { SITE } from "@/lib/site";

const ATLAS_14_URL = "https://hdsc.nws.noaa.gov/pfds/";
const FIELD: Record<FieldOptionId, "edgesPct" | "permeablePct"> = { edges: "edgesPct", permeable: "permeablePct" };

type View = "brief" | "markup" | "math";
const VIEWS: Array<{ id: View; label: string }> = [
  { id: "brief", label: "The brief" },
  { id: "markup", label: "Aerial to mark up" },
  { id: "math", label: "The math" },
];

/** A number the preparer types. Empty means not supplied; anything unreadable stays unreadable and withholds the brief. */
function TypedNumber({ id, label, unit, value, onChange, invalid, hint }: { id: string; label: string; unit: string; value: number | undefined; onChange: (v: number | undefined) => void; invalid: boolean; hint?: string }) {
  const [text, setText] = useState(value !== undefined && Number.isFinite(value) ? String(value) : "");
  return (
    <div className="field-typed">
      <label htmlFor={id}>{label}</label>
      <div>
        <input
          id={id}
          value={text}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={invalid || undefined}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            onChange(e.target.value.trim() ? readTyped(e.target.value) : undefined);
          }}
        />
        <span>{unit}</span>
      </div>
      {hint && <p id={`${id}-hint`}>{hint}</p>}
    </div>
  );
}

function Actions({ blocked, query, view, note, onDownload, className = "" }: { blocked: string | null; query: string; view: View; note: string; onDownload: () => void; className?: string }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  useEffect(() => setCopied(null), [query]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?${query}`);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };
  return (
    <div className={`field-print ${className}`}>
      <button type="button" className="demo-button" disabled={Boolean(blocked)} onClick={view === "math" ? onDownload : () => window.print()}>
        {view === "math" ? "Download the spreadsheet" : "Print or save as PDF"}
      </button>
      <button type="button" className="field-copy" disabled={Boolean(blocked)} onClick={() => void copy()}>
        Copy link to this brief
      </button>
      <p role="status">{blocked ?? (copied === "yes" ? "Link copied. It reopens this lot and scenario." : copied === "no" ? "The browser blocked copying. Use the address bar instead." : note)}</p>
    </div>
  );
}

/**
 * Controls beside the sheet, for any lot. The storm and the lot stay put while
 * one option changes, and the address bar always reopens what is on screen.
 */
export function BriefWorkbench({
  site,
  provenance,
  waiting = null,
  readingGround = false,
  aside,
  siteSources,
}: {
  site: BriefSite;
  provenance?: FixtureProvenance;
  /** Set while the rain record is on its way; printing waits for it. */
  waiting?: string | null;
  /** True while the soil map and lidar are on their way. Printing does not wait: the sheet says they were not read. */
  readingGround?: boolean;
  aside?: ReactNode;
  siteSources?: ReactNode;
}) {
  const [params, setParams] = useSearchParams();
  const [scenario, setScenario] = useState<FieldScenario>(() => readScenario(params));
  const query = briefQuery(site, scenario);
  const [view, setView] = useState<View>("brief");
  // Browsers offer the title as the PDF's file name.
  usePageTitle(`${site.name}, ${{ brief: "field brief", markup: "mark-up sheet", math: "calculation" }[view]}`);
  const [imagery, setImagery] = useState<MarkupStatus>("loading");
  const onImagery = useCallback((status: MarkupStatus) => setImagery(status), []);
  // Typed fields hold their own text, so a reset has to start them afresh.
  const [resets, setResets] = useState(0);

  // Keep the address bar in step so the scenario can be shared. Debounced:
  // browsers throttle rapid history writes while a slider is being dragged.
  useEffect(() => {
    const siteMatches = Object.entries(site.params).every(([k, v]) => params.get(k) === v);
    if (siteMatches && scenarioQuery(scenario) === scenarioQuery(readScenario(params))) return;
    const here = window.location.href;
    // This page stays up while the next one loads. Writing then would undo the visitor's click.
    const timer = setTimeout(() => window.location.href === here && setParams(query, { replace: true }), 250);
    return () => clearTimeout(timer);
  }, [query, site, scenario, params, setParams]);

  const storms = useMemo(() => siteStorms(site), [site]);
  const result = useMemo(() => buildBrief(site, scenario), [site, scenario]);
  const change = (patch: Partial<FieldScenario>) => setScenario((s) => ({ ...s, ...patch }));
  const stormPending = waiting !== null && !result.ok && storms[scenario.stormId as SiteStormId]?.basis === "gauge";
  const blocked = view === "markup" ? (imagery === "loading" ? "Loading the photograph…" : null) : (waiting ?? (result.ok ? null : "Fix the scenario first."));
  const note = {
    brief: readingGround ? "Still reading the soil map and lidar. Printed now, the page will say so." : "One US Letter page.",
    markup: readingGround ? "Still reading the lidar. Printed now, the sheet has no slope or high and low corners." : "One US Letter page. Print at 100%, not “fit to page”, or the scale is wrong.",
    math: "An Excel file with working formulas. Change an input and the rest follows.",
  }[view];
  const actions = { blocked, query, view, note, onDownload: () => result.ok && downloadMath(result.brief) };
  const sheetRef = useRef<HTMLDivElement>(null);
  // Not a plain hash link: the address bar holds the scenario, and Back should leave the page.
  const seeSheet = (e: MouseEvent) => {
    e.preventDefault();
    sheetRef.current?.scrollIntoView();
    sheetRef.current?.focus({ preventScroll: true });
  };
  const outOfRange = (v: number | undefined, { min, max }: { min: number; max: number }) => v !== undefined && !(v >= min && v <= max);

  return (
    <div className="field-page-body">
      <section className="field-controls" aria-label="Scenario">
        <a href="#field-sheet" className="field-jump" onClick={seeSheet}>
          See the brief
        </a>
        <h2>Change one option</h2>
        <p>The storm, the lot and the other option stay as they are.</p>
        {PARKING_FIELD_OPTIONS.map((o) => {
          const pct = scenario[FIELD[o.id]];
          const valid = Number.isInteger(pct) && pct >= o.minPct && pct <= o.maxPct;
          const line = readout(result, o.id);
          return (
            <Slider
              key={o.id}
              id={o.id}
              label={`${o.label}, share of the lot`}
              value={valid ? pct : o.minPct}
              min={o.minPct}
              max={o.maxPct}
              step={1}
              format={(v) => (valid ? `${v}%` : "Not set")}
              onChange={(v) => change({ [FIELD[o.id]]: v })}
              hint={line}
              valueText={line ? `${pct}%. ${line}` : undefined}
            />
          );
        })}
        <Choice<StormId>
          name="storm"
          legend="Storm, the same for every column"
          value={scenario.stormId as StormId}
          onChange={(stormId) => change({ stormId })}
          options={[
            ...(Object.keys(storms) as SiteStormId[]).map((id) => ({
              id,
              label: storms[id].label,
              detail: Number.isFinite(storms[id].mm) ? formatStormDepth(storms[id].mm) : waiting ? "Reading the gauge…" : "No usable record",
            })),
            { id: "own", label: "Your own depth", detail: "From your code or a design storm" },
          ]}
        />
        {scenario.stormId === "own" && (
          <div className="field-own" key={`storm-${resets}`}>
            <TypedNumber
              id="own-depth"
              label="Rain depth"
              unit="in"
              value={scenario.ownIn}
              onChange={(ownIn) => change({ ownIn })}
              invalid={scenario.ownIn === undefined || outOfRange(scenario.ownIn, OWN_STORM_IN)}
              hint={`From ${OWN_STORM_IN.min} to ${OWN_STORM_IN.max} inches.`}
            />
            <div className="field-typed">
              <label htmlFor="own-basis">Where it comes from</label>
              <input id="own-basis" defaultValue={scenario.ownBasis ?? ""} maxLength={BASIS_LIMIT} autoComplete="off" onChange={(e) => change({ ownBasis: e.target.value || undefined })} aria-describedby="own-basis-hint" />
              <p id="own-basis-hint">
                Printed on the brief, such as “10-year, 24-hour, NOAA Atlas 14”. <a href={ATLAS_14_URL}>Look up NOAA depths</a> at {site.location}.
              </p>
            </div>
          </div>
        )}
        <details className="field-costs" open={scenario.gardenCost !== undefined || scenario.pavingCost !== undefined || undefined} key={`costs-${resets}`}>
          <summary>Use your own unit costs</summary>
          <TypedNumber id="own-garden-cost" label="Rain garden" unit="$/ft²" value={scenario.gardenCost} onChange={(gardenCost) => change({ gardenCost })} invalid={outOfRange(scenario.gardenCost, OWN_COST)} />
          <TypedNumber
            id="own-paving-cost"
            label="Permeable paving"
            unit="$/ft²"
            value={scenario.pavingCost}
            onChange={(pavingCost) => change({ pavingCost })}
            invalid={outOfRange(scenario.pavingCost, OWN_COST)}
            hint="Leave one empty to keep its published range. The brief marks yours as entered by you."
          />
        </details>
        {aside}
        {scenarioQuery(scenario) !== scenarioQuery(REFERENCE_SCENARIO) && (
          <button type="button" className="field-reset" onClick={() => {
              setScenario(REFERENCE_SCENARIO);
              setResets((n) => n + 1);
            }}>
            Reset to the reference options
          </button>
        )}
        {result.ok && !waiting && <div className="field-drainage">
          <h3>Test drainage and ponding</h3>
          <p>Take one layout into a timed storm. Size the outlet, check code volumes and review infiltration evidence.</p>
          <div>{result.brief.options.map(o => <Link key={o.id} to={drainageLink(result.brief, o.id)}>Study {o.label.toLowerCase()} →</Link>)}</div>
        </div>}
        <Actions {...actions} />
        {result.ok && !waiting && <UrbanDownload brief={result.brief} trees={false} source={site.path === "/demos/parking-lot/brief" ? FLUSHING_PARKING_RECORD.osmUrl : undefined} />}
        <SaveToSites site={site} scenario={scenario} blocked={waiting ?? (readingGround ? "Still reading the soil map and lidar." : result.ok ? null : "Fix the scenario first.")} />
      </section>

      <div className="field-page-sheet" id="field-sheet" ref={sheetRef} tabIndex={-1}>
        <div className="field-views">
          <Choice<View> name="view" legend="Show" value={view} onChange={setView} options={VIEWS} />
        </div>
        {view === "markup" ? (
          <FieldMarkup site={site} query={query} onStatus={onImagery} />
        ) : result.ok ? (
          view === "math" ? <BriefMath brief={result.brief} /> : <ParkingFieldBrief brief={result.brief} />
        ) : stormPending ? (
          <p className="demo-loading" role="status">{waiting}</p>
        ) : (
          <section className="field-withheld" role="alert">
            <h2>No brief for this scenario</h2>
            <p>An input is missing or out of range, so no numbers are shown.</p>
            <ul>
              {result.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </section>
        )}
        <Actions {...actions} className="field-print--end" />
        <Sources
          provenance={provenance}
          extra={
            <>
              {siteSources}
              <h4>Methods</h4>
              <ul>
                <li>Runoff: USDA TR-55 curve number method, CN 98 for impervious surfaces, initial abstraction 0.2S.</li>
                <li>Capture: each practice stores water up to its footprint times an effective storage depth. Inflow is rain on the footprint plus runoff from the asphalt draining to it. The rest leaves the lot.</li>
                <li>Soil and slope: printed as published records and used for the drawings only. No runoff, storage or cost figure changes with them.</li>
                <li>“Kept out” means runoff leaving the lot today minus runoff leaving it with the option.</li>
                <li>Spaces by area: the rain garden’s share of the lot times each parking count on record. No count is treated as correct, and none is made up.</li>
                <li>
                  This brief says nothing about where flooding happens. The project’s separate routed-flow model did not beat simple low elevation at locating reported street flooding (
                  <a href={`${SITE.repoUrl}/blob/main/experiments/routing/R5-311-association-holdout/REPORT.md`}>holdout report R5</a>), and it is not used here.
                </li>
              </ul>
              <h4>Unit costs</h4>
              <ul>
                {PARKING_FIELD_OPTIONS.flatMap((o) => GI_PRACTICES[o.allocation.practice].costSources.map((s) => <li key={s}>{s}</li>))}
                <li>Costs cover the published construction range only. Nothing is added for design, permits, utility work or upkeep.</li>
              </ul>
            </>
          }
        />
      </div>
    </div>
  );
}
