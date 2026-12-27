import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AppNav } from "@/components/AppNav";
import { SiteFooter } from "@/components/SiteFooter";
import { HalfStreetMap } from "@/components/city/HalfStreetMap";
import { HalfStreetNotes } from "@/components/city/HalfStreetNotes";
import { usePageTitle } from "@/hooks/use-page-title";
import { halfStreetLot, halfStreetStorm } from "@/lib/city/halfStreet";
import { halfStreetLink } from "@/lib/drainage/links";
import { SITE } from "@/lib/site";
import "@/styles/demos.css";
import "@/styles/half-street.css";

const depths = [0.5, 1, 1.2, 2, 2.6, 4, 8.3];
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const volume = (value: number) => number.format(value) + " ft³";
const area = (share: number) => number.format(halfStreetLot.site.areaM2 * share / 0.3048 ** 2) + " ft²";

function StormTest() {
  const { state } = useLocation();
  const [rain, setRain] = useState<number>(() => depths.includes(state?.depth) ? state.depth : 4);
  const [available, setAvailable] = useState(100);
  const [low, setLow] = useState(false);
  const event = halfStreetStorm(rain, available, low ? "low" : "central");

  return (
    <section className="hs-storm" aria-labelledby="hs-storm-heading">
      <h2 id="hs-storm-heading">How much water needs a way out?</h2>
      <div className="hs-screen">
        <fieldset>
          <legend>Rainfall in inches</legend>
          <div className="hs-depths">
            {depths.map(d => <button key={d} type="button" aria-pressed={rain === d} onClick={() => setRain(d)}>{d}</button>)}
          </div>
        </fieldset>
        <label className="hs-slider">
          <span>Storage available at the start</span><b>{available}%</b>
          <input type="range" min={0} max={100} step={5} value={available} aria-label="Storage available at the start"
            aria-valuetext={available + "% available"} onChange={e => setAvailable(e.target.valueAsNumber)} />
        </label>
        <label className="hs-low"><input type="checkbox" checked={low} onChange={e => setLow(e.target.checked)} /> Test shallower storage</label>
      </div>
      <p className="hs-print">{rain} in rain · {available}% available · {low ? "Shallower" : "Central"} storage</p>
      <div className="hs-result" aria-live="polite" aria-atomic="true">
        <strong>{volume(event.overflowFt3)}</strong> estimated overflow
        <div className="hs-bar" aria-hidden="true"><div style={{ width: 100 * event.storedFt3 / event.inflowFt3 + "%" }} /></div>
        <div className="hs-balance">
          <span>Held temporarily <b>{volume(event.storedFt3)}</b></span>
          <span>Total inflow <b>{volume(event.inflowFt3)}</b></span>
        </div>
        <p>{event.overflowFt3 === 0
          ? "Modeled inflow fits. A clogged inlet or fast burst could still cause ponding."
          : "Water above capacity needs another place to collect or drain."} Asphalt alone would generate {volume(event.baselineFt3)} of runoff.</p>
      </div>
      <p className="hs-fine">The model counts direct rain on each treatment and runoff from its assigned asphalt. It assumes no outside inflow, native infiltration or drain release during the storm. It cannot predict flood depth or safety.</p>
      <p className="hs-screen hs-bottom"><Link to={halfStreetLink(rain, available, low)}>Study drainage, ponding and code requirements →</Link></p>
    </section>
  );
}

function Evidence() {
  return (
    <section className="hs-evidence" aria-label="Study basis and limitations">
      <div>
        <p className="hs-key">01 / Proposed design</p>
        <h2>Two separate drainage areas</h2>
        <p>Permeable bays cover 30% ({area(0.3)}) and receive runoff from another 35% of the lot. Rain gardens cover 6% ({area(0.06)}) and receive the other 29%. Trees add shade only.</p>
        <p>Effective water storage depths are 0.12 m for paving and 0.33 m for gardens. The shallower test uses 0.08 m and 0.24 m. These assumptions describe available water space. Excavation depth requires engineering review.</p>
      </div>
      <div>
        <p className="hs-key">02 / Mapped evidence</p>
        <h2>Check the western edge</h2>
        <p>FEMA maps a 0.2% annual-chance flood area over part of this lot. Confirm the record lot, surveyed elevations, low points and escape route before placing a garden.</p>
        <p>No published <a href="https://doee.dc.gov/service/IFM">DC stormwater flood patch</a> intersected this outline at 2.6 or 8.3 inches over 24 hours. The maps omit patches of 5,000 ft² or less and depths below 6 inches. Smaller ponding areas can still affect access.</p>
      </div>
      <div>
        <p className="hs-key">03 / Review pending</p>
        <h2>No field verification yet</h2>
        <p>Check <a href="https://doee.dc.gov/publication/title-20-chapter-31-flood-hazard-rules">DC floodplain review</a> for shaded Zone X and <a href="https://doee.dc.gov/swregs">stormwater requirements</a> for the actual work area. Temporary storage alone does not demonstrate retention compliance.</p>
        <p>Use zero native infiltration credit pending soil tests. Confirm a safe overflow route and outlet capacity. No infiltration rate is guaranteed. This study cannot authorize construction.</p>
      </div>
    </section>
  );
}

export default function HalfStreetPage() {
  usePageTitle("Half Street SW field study");
  return (
    <div className="demo-page hs-page">
      <AppNav />
      <main id="main" className="hs-wrap">
        <div className="hs-top hs-screen">
          <Link to={"/city?lot=" + halfStreetLot.stop.id}>← DC lot comparison</Link>
          <a href="#field-notes">Field worksheet ↓</a>
          <button type="button" onClick={() => window.print()}>Print study and notes</button>
        </div>
        <header className="hs-heading">
          <p className="hs-key">Washington, DC · Preliminary drainage study</p>
          <h1>Half Street SW</h1>
          <p>{area(1)} of mapped parking between L and M Streets. Test a fixed mix of permeable paving and rain gardens before a site visit.</p>
        </header>
        <div className="hs-grid">
          <HalfStreetMap />
          <StormTest />
        </div>
        <Evidence />
        <p className="hs-credit">Parking outline <a href={halfStreetLot.source}>OSM way {halfStreetLot.stop.id} v8</a> · <a href={SITE.repoUrl + "/blob/main/src/lib/city/README.md#half-street-sw-field-study"}>Calculations, sources and limits</a> · Mannahatta / Vers3Dynamics</p>
        <div id="field-notes">
          <HalfStreetNotes />
          <button className="hs-screen hs-bottom" type="button" onClick={() => window.print()}>Print study and notes</button>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
