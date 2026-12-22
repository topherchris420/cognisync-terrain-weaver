import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AppNav } from "@/components/AppNav";
import { Choice, FixtureMessage, Slider, Sources } from "@/components/demos/DemoKit";
import { ParkingFieldBrief } from "@/components/demos/ParkingFieldBrief";
import { useFixture } from "@/components/demos/useDemo";
import { usePageTitle } from "@/hooks/use-page-title";
import { PARKING_FIXTURE_URL, type ParkingData } from "@/lib/agri/fixtures";
import { formatUsd } from "@/lib/agri/format";
import { GI_PRACTICES } from "@/lib/agri/gi";
import {
  buildFieldBrief,
  formatStormDepth,
  formatVolume,
  keptOut,
  PARKING_FIELD_OPTIONS,
  parkingStorms,
  readScenario,
  REFERENCE_SCENARIO,
  scenarioQuery,
  type FieldBriefResult,
  type FieldOptionId,
  type FieldScenario,
  type StormId,
} from "@/lib/agri/parkingFieldBrief";
import { SITE } from "@/lib/site";

const FIELD: Record<FieldOptionId, "edgesPct" | "permeablePct"> = { edges: "edgesPct", permeable: "permeablePct" };

/** What one option does in this storm, for the line under its slider. */
function readout(result: FieldBriefResult, id: FieldOptionId): string | undefined {
  if (!result.ok) return undefined;
  const { brief } = result;
  const option = brief.options.find((o) => o.id === id)!;
  return `Keeps out ${formatVolume(brief, keptOut(brief, option).central)} of ${formatVolume(brief, brief.baseline)} m³, for about ${formatUsd(option.cost.central)}.`;
}

function PrintButton({ disabled, className = "" }: { disabled: boolean; className?: string }) {
  return (
    <div className={`field-print ${className}`}>
      <button type="button" className="demo-button" disabled={disabled} onClick={() => window.print()}>
        Print or save as PDF
      </button>
      <p>{disabled ? "Fix the scenario to print." : "One US Letter page."}</p>
    </div>
  );
}

const ParkingFieldBriefPage = () => {
  usePageTitle("Flushing field brief");
  const state = useFixture<ParkingData>(PARKING_FIXTURE_URL);
  const [params, setParams] = useSearchParams();
  const [scenario, setScenario] = useState<FieldScenario>(() => readScenario(params));
  const query = scenarioQuery(scenario);

  // Keep the address bar in step so the scenario can be shared. Debounced:
  // browsers throttle rapid history writes while a slider is being dragged.
  useEffect(() => {
    if (query === scenarioQuery(readScenario(params))) return;
    const timer = setTimeout(() => setParams(query, { replace: true }), 250);
    return () => clearTimeout(timer);
  }, [query, params, setParams]);

  const fixture = state.status === "ready" ? state.fixture : null;
  const storms = useMemo(() => (fixture ? parkingStorms(fixture.data?.rain?.dailyMm ?? []) : null), [fixture]);
  const result = useMemo(() => (fixture ? buildFieldBrief(fixture, scenario) : null), [fixture, scenario]);
  const change = (patch: Partial<FieldScenario>) => setScenario((s) => ({ ...s, ...patch }));

  return (
    <div className="atlas-app demo-page">
      <AppNav />
      <main id="main" className="field-page">
        <header className="field-page-head">
          <Link to="/demos/parking-lot" className="demo-back">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Queens parking lot
          </Link>
          <h1>Create a field brief</h1>
          <p>Compare two retrofits of one Queens lot under the same storm. Change one, see what moves, and print the page for your site visit.</p>
        </header>
        {!fixture || !storms || !result ? (
          <FixtureMessage state={state} />
        ) : (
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
                options={(Object.keys(storms) as StormId[]).map((id) => ({ id, label: storms[id].label, detail: Number.isFinite(storms[id].mm) ? formatStormDepth(storms[id].mm) : "No usable record" }))}
              />
              {query !== scenarioQuery(REFERENCE_SCENARIO) && (
                <button type="button" className="field-reset" onClick={() => setScenario(REFERENCE_SCENARIO)}>
                  Reset to the reference options
                </button>
              )}
              <PrintButton disabled={!result.ok} />
            </section>

            <div className="field-page-sheet">
              {result.ok ? (
                <ParkingFieldBrief brief={result.brief} />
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
              <PrintButton disabled={!result.ok} className="field-print--end" />
              <Sources
                provenance={fixture.provenance}
                extra={
                  <>
                    <h4>Methods</h4>
                    <ul>
                      <li>Runoff: USDA TR-55 curve number method, CN 98 for impervious surfaces, initial abstraction 0.2S.</li>
                      <li>Capture: each practice stores water up to its footprint times an effective storage depth. Inflow is rain on the footprint plus runoff from the asphalt draining to it. The rest leaves the lot.</li>
                      <li>“Kept out” means runoff leaving the lot today minus runoff leaving it with the option.</li>
                      <li>Spaces by area: the rain garden’s share of the lot times each published count. Neither count is treated as correct.</li>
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
        )}
      </main>
    </div>
  );
};

export default ParkingFieldBriefPage;
