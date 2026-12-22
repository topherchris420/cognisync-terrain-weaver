import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Choice, Slider, Sources } from "@/components/demos/DemoKit";
import { ParkingFieldBrief } from "@/components/demos/ParkingFieldBrief";
import { usePageTitle } from "@/hooks/use-page-title";
import type { FixtureProvenance } from "@/lib/agri/fixtures";
import { GI_PRACTICES } from "@/lib/agri/gi";
import {
  briefQuery,
  buildBrief,
  formatStormDepth,
  PARKING_FIELD_OPTIONS,
  readout,
  readScenario,
  REFERENCE_SCENARIO,
  scenarioQuery,
  siteStorms,
  type BriefSite,
  type FieldOptionId,
  type FieldScenario,
  type StormId,
} from "@/lib/agri/parkingFieldBrief";
import { SITE } from "@/lib/site";

const FIELD: Record<FieldOptionId, "edgesPct" | "permeablePct"> = { edges: "edgesPct", permeable: "permeablePct" };

function Actions({ blocked, query, className = "" }: { blocked: string | null; query: string; className?: string }) {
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
      <button type="button" className="demo-button" disabled={Boolean(blocked)} onClick={() => window.print()}>
        Print or save as PDF
      </button>
      <button type="button" className="field-copy" disabled={Boolean(blocked)} onClick={() => void copy()}>
        Copy link to this brief
      </button>
      <p role="status">{blocked ?? (copied === "yes" ? "Link copied. It reopens this lot and scenario." : copied === "no" ? "The browser blocked copying. Use the address bar instead." : "One US Letter page.")}</p>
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
  aside,
  siteSources,
}: {
  site: BriefSite;
  provenance?: FixtureProvenance;
  /** Set while the rain record is on its way; printing waits for it. */
  waiting?: string | null;
  aside?: ReactNode;
  siteSources?: ReactNode;
}) {
  usePageTitle(`${site.name} field brief`);
  const [params, setParams] = useSearchParams();
  const [scenario, setScenario] = useState<FieldScenario>(() => readScenario(params));
  const query = briefQuery(site, scenario);

  // Keep the address bar in step so the scenario can be shared. Debounced:
  // browsers throttle rapid history writes while a slider is being dragged.
  useEffect(() => {
    const siteMatches = Object.entries(site.params).every(([k, v]) => params.get(k) === v);
    if (siteMatches && scenarioQuery(scenario) === scenarioQuery(readScenario(params))) return;
    const timer = setTimeout(() => setParams(query, { replace: true }), 250);
    return () => clearTimeout(timer);
  }, [query, site, scenario, params, setParams]);

  const storms = useMemo(() => siteStorms(site), [site]);
  const result = useMemo(() => buildBrief(site, scenario), [site, scenario]);
  const change = (patch: Partial<FieldScenario>) => setScenario((s) => ({ ...s, ...patch }));
  const stormPending = waiting !== null && !result.ok && storms[scenario.stormId as StormId]?.basis === "gauge";
  const blocked = waiting ?? (result.ok ? null : "Fix the scenario to print.");

  return (
    <div className="field-page-body">
      <section className="field-controls" aria-label="Scenario">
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
          options={(Object.keys(storms) as StormId[]).map((id) => ({
            id,
            label: storms[id].label,
            detail: Number.isFinite(storms[id].mm) ? formatStormDepth(storms[id].mm) : waiting ? "Reading the gauge…" : "No usable record",
          }))}
        />
        {aside}
        {scenarioQuery(scenario) !== scenarioQuery(REFERENCE_SCENARIO) && (
          <button type="button" className="field-reset" onClick={() => setScenario(REFERENCE_SCENARIO)}>
            Reset to the reference options
          </button>
        )}
        <Actions blocked={blocked} query={query} />
      </section>

      <div className="field-page-sheet">
        {result.ok ? (
          <ParkingFieldBrief brief={result.brief} />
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
        <Actions blocked={blocked} query={query} className="field-print--end" />
        <Sources
          provenance={provenance}
          extra={
            <>
              {siteSources}
              <h4>Methods</h4>
              <ul>
                <li>Runoff: USDA TR-55 curve number method, CN 98 for impervious surfaces, initial abstraction 0.2S.</li>
                <li>Capture: each practice stores water up to its footprint times an effective storage depth. Inflow is rain on the footprint plus runoff from the asphalt draining to it. The rest leaves the lot.</li>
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
