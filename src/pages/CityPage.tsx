import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AppNav } from "@/components/AppNav";
import { SiteFooter } from "@/components/SiteFooter";
import { LotConcept } from "@/components/city/LotConcept";
import { Neighborhood } from "@/components/city/Neighborhood";
import { UrbanDownload } from "@/components/city/UrbanDownload";
import { ParkingFieldBrief } from "@/components/demos/ParkingFieldBrief";
import { usePageTitle } from "@/hooks/use-page-title";
import { formatUsdRange } from "@/lib/agri/format";
import { briefQuery, buildBrief, formatArea, formatVolume, keptOut, PARKING_FIELD_OPTIONS, percent, readScenario, type FieldOptionId, type FieldScenario } from "@/lib/agri/parkingFieldBrief";
import { lotById, lots, type Lot } from "@/lib/city/lots";
import { drainageLink } from "@/lib/drainage/links";
import "@/styles/atlas.css";
import "@/styles/demos.css";
import "@/styles/city.css";

const depths = [0.5, 1, 2, 4];
const byDepth = (depth: number) => depth === 1 ? { stormId: "inch" } : { stormId: "own", ownIn: depth, ownBasis: "Illustrative comparison" };

export default function CityPage() {
  usePageTitle("Mannahatta × OpenCities");
  const [params, setParams] = useSearchParams();
  const [option, show] = useState<FieldOptionId | "today">("edges");
  const [trees, sketch] = useState(true);
  const lot = params.has("lot") ? lotById(params.get("lot")) : lots[0];
  const scenario = readScenario(params);
  const change = useCallback((next: Lot, input: FieldScenario) => {
    setParams(briefQuery(next.site, input), { replace: true, preventScrollReset: true });
  }, [setParams]);
  const choose = useCallback((next: Lot) => change(next, readScenario(params)), [params, change]);
  const result = lot && buildBrief(lot.site, scenario);
  const depth = scenario.stormId === "inch" ? 1 : scenario.stormId === "own" ? scenario.ownIn : undefined;
  // Only offer comparisons this page can faithfully reproduce, including printed links.
  if (!lot || !result?.ok || !depth || !depths.includes(depth) || scenario.gardenCost !== undefined || scenario.pavingCost !== undefined) {
    return (
      <div className="atlas-app demo-page"><AppNav /><main id="main" className="field-page">
        <h1>Check the lot and storm</h1>
        <p role="alert">This link does not describe an available DC comparison. No estimates were made.</p>
        <Link to="/city" className="demo-back">Open the reference lot</Link>
      </main></div>
    );
  }

  const { brief } = result;
  const { site, stop } = lot;
  const update = (patch: Partial<FieldScenario>) => change(lot, { ...scenario, ...patch });
  const selected = brief.options.find((item) => item.id === option);
  const config = PARKING_FIELD_OPTIONS.find((item) => item.id === option);
  const size = option === "edges" ? scenario.edgesPct : scenario.permeablePct;
  const volume = (m3: number) => formatVolume(brief, m3) + " ft³";
  return (
    <div className="atlas-app demo-page">
      <AppNav />
      <main id="main" className="field-page city-study">
        <div className="city-interactive">
          <header className="city-heading">
            <p className="city-kicker">Mannahatta × OpenCities &nbsp; / &nbsp; Washington, DC</p>
            <h1>What could this lot become?</h1>
            <p>Pick a lot. Walk the block in 3D, then see how much rain a different surface could hold back.</p>
          </header>
          <div className="city-columns">
            <Neighborhood lot={lot} choose={choose} />
            <section className="city-design" aria-labelledby="concept-title">
              <div className="city-row">
                <h2 id="concept-title">{site.name}</h2>
                <span>{formatArea(site.areaM2)}</span>
              </div>
              <div className="city-drawing">
                <LotConcept brief={brief} option={option} trees={trees && option !== "today"} />
                <span className="city-tag">{option === "today" ? "Asphalt assumption" : "Concept sketch"}</span>
              </div>
              <div className="city-switch" role="group" aria-label="Preview a design">
                <button type="button" aria-pressed={option === "today"} onClick={() => show("today")}>Asphalt</button>
                {PARKING_FIELD_OPTIONS.map((o) => <button key={o.id} type="button" aria-pressed={option === o.id} onClick={() => show(o.id)}>{o.label}</button>)}
              </div>
              {config && selected ? (
                <>
                  <label className="city-size">
                    <span>{config.label} area</span><strong>{size}% · {formatArea(selected.footprintM2)}</strong>
                    <input type="range" aria-label={config.label + " share of lot"} min={config.minPct} max={config.maxPct} value={size} aria-valuetext={size + "%"} onChange={(e) => {
                      const value = e.target.valueAsNumber;
                      update(option === "edges" ? { edgesPct: value } : { permeablePct: value });
                    }} />
                  </label>
                  <label className="city-trees"><input type="checkbox" checked={trees} onChange={(e) => sketch(e.target.checked)} /> Sketch a tree row <span>Visual only, no runoff or cost credit</span></label>
                </>
              ) : <p className="city-note">The baseline treats the entire outline as asphalt. Stall markings are illustrative. Check pavement and planting beds on site.</p>}
            </section>
          </div>
          <section className="city-summary" aria-labelledby="compare-title">
            <div className="city-row">
              <h2 id="compare-title">Screening estimates</h2>
              <label>Rain depth
                <select value={depth} onChange={(e) => change(lot, { edgesPct: scenario.edgesPct, permeablePct: scenario.permeablePct, ...byDepth(Number(e.target.value)) })}>
                  {depths.map((n) => <option key={n} value={n}>{n} in</option>)}
                </select>
              </label>
            </div>
            <div className="city-estimates" aria-live="polite">
              <div>
                <h3>Asphalt · runoff leaving the lot</h3>
                <strong>{volume(brief.baseline)}</strong>
                <p>Baseline for both alternatives</p>
              </div>
              {brief.options.map((o) => {
                const kept = keptOut(brief, o);
                return (
                  <div key={o.id} data-practice={o.id}>
                    <h3>{o.label} · {percent(o.allocation.footprintShare)} of lot</h3>
                    <strong>{volume(kept.central)} kept out</strong>
                    <p>{volume(o.central)} leaves the lot{kept.span && " · " + kept.span + " ft³ kept out across storage assumptions"}</p>
                    <p>Construction {formatUsdRange(o.cost)}</p>
                  </div>
                );
              })}
            </div>
            <p className="city-note">Compare each option separately. The model assumes empty storage and an asphalt lot. Published US costs exclude upkeep. Verify grade, soil, utilities and drains before design. These estimates cannot predict flooding.</p>
            {brief.cautions.map((note) => <p key={note} className="city-note">{note}</p>)}
          </section>
          {stop.id === "48110941" && (
            <div className="city-half">
              <div>
                <h2>Half Street field study</h2>
                <p className="city-note">Test a separate, fixed layout with both paving and gardens. Check the flood zone and prepare a site visit.</p>
              </div>
              <Link to="/city/half-street" state={{ depth }}>Open field study →</Link>
            </div>
          )}
          <div className="city-actions">
            <button type="button" className="demo-button" onClick={() => window.print()}>Print field brief</button>
            {selected && <Link to={drainageLink(brief, selected.id)}>Study {selected.label.toLowerCase()} drainage →</Link>}
            <Link to="/brief">Outline another lot</Link>
            <a href="/open-cities/index.html">Explore Manhattan and Queens</a>
            <a href={lot.source}>OpenStreetMap way {stop.id}</a>
            <span>{stop.at.map((n) => n.toFixed(5)).join(", ")}</span>
          </div>
          <UrbanDownload brief={brief} trees={trees} source={lot.source} />
        </div>
        <div className="city-paper"><ParkingFieldBrief brief={brief} /></div>
      </main>
      <SiteFooter />
    </div>
  );
}
