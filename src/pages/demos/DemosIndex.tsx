import { Link } from "react-router-dom";
import { AppNav } from "@/components/AppNav";
import { usePageTitle } from "@/hooks/use-page-title";
import "@/styles/atlas.css";
import "@/styles/demos.css";

const CASES = [
  {
    to: "/demos/parking-lot",
    place: "Flushing, Queens",
    question: "Could this parking lot keep its rain out of the sewer?",
    change: "Swap asphalt for planted basins, permeable paving or trees.",
    data: "A real municipal lot, ten years of Central Park rain, published costs.",
    art: "lot",
  },
  {
    to: "/demos/vineyard",
    place: "Kakheti, Georgia",
    question: "Is this vineyard behaving normally this season?",
    change: "Pick a season, then change the inter-rows and irrigation.",
    data: "234 Sentinel-2 views from 2019 to 2026, terrain, soil and weather.",
    art: "vineyard",
  },
  {
    to: "/demos/restoration",
    place: "An illustrative hillslope",
    question: "Which way of restoring this slope holds the most soil and water?",
    change: "Compare grazing rest, seeding, contour bunds and shrubs.",
    data: "Invented slope, published erosion and runoff factors.",
    art: "slope",
  },
] as const;

function CaseArt({ kind }: { kind: (typeof CASES)[number]["art"] }) {
  if (kind === "lot")
    return (
      <svg viewBox="0 0 160 100" aria-hidden="true">
        <rect x="18" y="16" width="124" height="68" className="demo-art-asphalt" />
        {Array.from({ length: 9 }, (_, i) => (
          <line key={i} x1={30 + i * 12} x2={30 + i * 12} y1="20" y2="42" className="demo-art-stall" />
        ))}
        <rect x="18" y="72" width="124" height="12" className="demo-art-revision" />
        <rect x="18" y="16" width="10" height="68" className="demo-art-revision" />
      </svg>
    );
  if (kind === "vineyard")
    return (
      <svg viewBox="0 0 160 100" aria-hidden="true">
        {Array.from({ length: 11 }, (_, i) => (
          <path key={i} d={`M${12 + i * 13},90 L${40 + i * 13},10`} className="demo-art-row" />
        ))}
        <path d="M10,70 C40,60 60,30 90,38 S140,20 152,24" className="demo-art-signal" />
      </svg>
    );
  return (
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <path d="M0,30 C50,36 90,60 160,82 L160,100 L0,100 Z" className="demo-art-ground" />
      {[40, 80, 120].map((x) => (
        <path key={x} d={`M${x - 10},${30 + x * 0.33} q10,-8 20,0`} className="demo-art-bund" />
      ))}
    </svg>
  );
}

const DemosIndex = () => {
  usePageTitle("Guided demonstrations");
  return (
    <div className="atlas-app demo-page">
      <AppNav />
      <main id="main" className="demo-index">
        <div className="demo-index-head">
          <h1>Three places, three decisions</h1>
          <p>
            Each demonstration takes about a minute and needs no account. You see what the data show, change something, and compare the result, with every number marked as an observation, a model estimate, an
            assumption or a what-if. None of them has been independently validated.
          </p>
        </div>
        <ol className="demo-cases">
          {CASES.map((c) => (
            <li key={c.to}>
              <Link to={c.to} className="demo-case-link">
                <span className="demo-case-art">
                  <CaseArt kind={c.art} />
                </span>
                <span className="demo-case-text">
                  <span className="demo-place">{c.place}</span>
                  <span className="demo-case-question">{c.question}</span>
                  <span className="demo-case-change">{c.change}</span>
                  <span className="demo-case-data">{c.data}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
        <section className="demo-index-foot">
          <h2>Using your own place</h2>
          <p>
            For a parking lot in the United States, <Link to="/brief">outline it and make a field brief</Link>. For a neighbourhood anywhere, the <Link to="/analyze">map studio</Link> reads today’s absorption, tests
            interventions and exports a report. Agricultural analysis of your own
            fields is not built yet; the vineyard demonstration shows what it would involve.
          </p>
        </section>
      </main>
    </div>
  );
};

export default DemosIndex;
