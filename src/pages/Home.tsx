import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppNav } from "@/components/AppNav";
import { Slider } from "@/components/demos/DemoKit";
import { LotPlan } from "@/components/demos/LotPlan";
import { useFixture } from "@/components/demos/useDemo";
import { usePageTitle } from "@/hooks/use-page-title";
import { PARKING_FIXTURE_URL, type ParkingData } from "@/lib/agri/fixtures";
import { buildFieldBrief, formatStormDepth, formatVolume, PARKING_FIELD_OPTIONS, percent, readout, REFERENCE_SCENARIO, scenarioQuery } from "@/lib/agri/parkingFieldBrief";
import { SITE } from "@/lib/site";
import "@/styles/atlas.css";
import "@/styles/demos.css";
import "@/styles/parking-field-brief.css";
import "@/styles/site-brief.css";
import "@/styles/home.css";

const R5_URL = `${SITE.repoUrl}/blob/main/experiments/routing/R5-311-association-holdout/REPORT.md`;
const [garden] = PARKING_FIELD_OPTIONS;

/** The Queens comparison, live: the same function that fills the brief. */
function LiveComparison() {
  const state = useFixture<ParkingData>(PARKING_FIXTURE_URL);
  const [edgesPct, setEdgesPct] = useState(REFERENCE_SCENARIO.edgesPct);
  const scenario = { ...REFERENCE_SCENARIO, edgesPct };
  const result = useMemo(() => (state.status === "ready" ? buildFieldBrief(state.fixture, { ...REFERENCE_SCENARIO, edgesPct }) : null), [state, edgesPct]);
  if (state.status === "error" || (result && !result.ok))
    return <p className="home-sheet home-sheet--empty">The Queens example did not load. <Link to="/brief">Start with your own lot</Link>.</p>;
  if (!result?.ok) return <p className="home-sheet home-sheet--empty" role="status">Loading the Queens example…</p>;
  const { brief } = result;
  const columns = [{ id: "today", label: "Today", m3: brief.baseline, option: null }, ...brief.options.map((o) => ({ id: o.id, label: o.label, m3: o.central, option: o }))];
  return (
    <section className="home-sheet" aria-labelledby="home-sheet-title">
      <header>
        <h2 id="home-sheet-title">{brief.site.name}</h2>
        <p>Queens, New York. Runoff leaving the lot after {formatStormDepth(brief.storm.mm)} of rain.</p>
      </header>
      <ul className="home-columns">
        {columns.map(({ id, label, m3, option }) => (
          <li key={id}>
            <h3>{label}</h3>
            <LotPlan
              ring={brief.site.ring}
              practice={option ? (option.allocation.practice === "bioretention" ? "bioretention" : "permeable") : undefined}
              share={option?.allocation.footprintShare}
              grade={brief.site.grade}
              label={option ? `Schematic plan: ${percent(option.allocation.footprintShare)} of the lot changed.` : "Plan of the lot today, all asphalt."}
            />
            <div className="home-water" aria-hidden="true">
              <span style={{ height: `${(100 * m3) / brief.baseline}%` }} />
            </div>
            <p>
              <strong>{formatVolume(brief, m3)} ft³</strong>
            </p>
          </li>
        ))}
      </ul>
      <Slider
        id="home-garden"
        label="Give the rain garden more of the lot"
        value={edgesPct}
        min={garden.minPct}
        max={garden.maxPct}
        step={1}
        format={(v) => `${v}%`}
        onChange={setEdgesPct}
        hint={readout(result, "edges")}
        valueText={`${edgesPct}%. ${readout(result, "edges")}`}
      />
      <footer>
        <p>Model estimates on a mapped outline. The arrow is the ground’s fall in lidar. Not surveyed, not a design.</p>
        <Link to={`/demos/parking-lot/brief?${scenarioQuery(scenario)}`}>Open this brief</Link>
      </footer>
    </section>
  );
}

const Home = () => {
  usePageTitle();
  const navigate = useNavigate();
  const [place, setPlace] = useState("");
  const find = (e: FormEvent) => {
    e.preventDefault();
    const text = place.trim();
    navigate(text ? `/brief?${new URLSearchParams({ find: text })}` : "/brief");
  };
  return (
    <div className="atlas-app demo-page home">
      <AppNav />
      <main id="main">
        <div className="home-hero">
          <div className="home-pitch">
            <h1>{SITE.tagline}.</h1>
            <p>Outline the pavement, compare a rain garden with permeable paving under the same storm, and take one page to the site.</p>
            <form className="place-form" role="search" onSubmit={find}>
              <label htmlFor="home-find">Address or place in the United States</label>
              <div>
                <input id="home-find" value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="street-address" enterKeyHint="search" />
                <button type="submit">Find the lot</button>
              </div>
            </form>
            <p className="home-aside">
              Free, with no account. Or read the <Link to="/demos/parking-lot/brief">Queens example</Link> first.
            </p>
          </div>
          <LiveComparison />
        </div>

        <section className="home-steps" aria-labelledby="home-steps-title">
          <h2 id="home-steps-title">How a brief gets made</h2>
          <ol>
            <li>
              <h3>Outline the lot</h3>
              <p>Mark the corners on satellite imagery. The area comes from your outline, and you can drag any corner later.</p>
            </li>
            <li>
              <h3>Compare two retrofits</h3>
              <p>Rain comes from the nearest NOAA gauge with a near-complete ten-year record, or type your own design storm and unit costs. Change one option and the storm stays put.</p>
            </li>
            <li>
              <h3>Take it to the site</h3>
              <p>
                One page with runoff, cost ranges and the mapped soil and slope. Beside it, an aerial to scale for marking up, and the whole calculation as a spreadsheet you can check. <Link to="/demos/parking-lot/brief">See all three for Queens</Link>.
              </p>
            </li>
          </ol>
        </section>

        <section className="home-limits" aria-labelledby="home-limits-title">
          <h2 id="home-limits-title">What it can’t tell you</h2>
          <div>
            <p>
              A brief is pre-feasibility screening. It is not a drainage design, a flood prediction, a code-compliance determination or an infiltration guarantee. Soil and slope come from public maps nobody has checked on your lot, and
              drains stay unknown until somebody looks. The page says so.
            </p>
            <p>
              We also built a model that routes water across terrain. In a test set up in advance, on a storm it had not seen, it did worse than simple low elevation at locating reported street flooding. So the brief doesn’t use
              it, and <a href={R5_URL}>the result is published</a>.
            </p>
          </div>
        </section>

        <nav className="home-more" aria-label="The rest of the project">
          <h2>The research behind it</h2>
          <ul>
            <li>
              <Link to="/demos">Worked examples</Link>
              <span>The Queens lot in full, a vineyard in Georgia and an eroding hillslope.</span>
            </li>
            <li>
              <Link to="/analyze">Map studio</Link>
              <span>Whole neighborhoods: land cover, modeled storms and historical maps.</span>
            </li>
            <li>
              <a href={`${SITE.repoUrl}/blob/main/experiments/INDEX.md`}>Experiments</a>
              <span>Every registered test, including the ones that failed.</span>
            </li>
          </ul>
        </nav>
      </main>
      <footer className="home-foot">
        <p>
          {SITE.name} is open source, by {SITE.creator}. <a href={SITE.repoUrl}>Read the code</a>.
        </p>
      </footer>
    </div>
  );
};

export default Home;
