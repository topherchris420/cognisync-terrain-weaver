import { Link } from "react-router-dom";
import { AppNav } from "@/components/AppNav";
import { SiteFooter } from "@/components/SiteFooter";
import { usePageTitle } from "@/hooks/use-page-title";
import { AERIAL_CREDIT } from "@/lib/agri/queensAerial";
import "@/styles/atlas.css";
import "@/styles/demos.css";

const CASES = [
  {
    to: "/demos/parking-lot",
    place: "Flushing, Queens",
    question: "Could this parking lot keep its rain out of the sewer?",
    change: "Swap asphalt for planted basins, permeable paving or trees.",
    data: "A real municipal lot, ten years of Central Park rain, published costs.",
    image: "/images/example-lot.webp",
  },
  {
    to: "/demos/vineyard",
    place: "Kakheti, Georgia",
    question: "Is this vineyard behaving normally this season?",
    change: "Pick a season, then change the inter-rows and irrigation.",
    data: "234 Sentinel-2 views from 2019 to 2026, terrain, soil and weather.",
    image: "/images/example-vineyard.webp",
  },
  {
    to: "/demos/restoration",
    place: "An illustrative hillslope",
    question: "Which way of restoring this slope holds the most soil and water?",
    change: "Compare grazing rest, seeding, contour bunds and shrubs.",
    data: "Invented slope, published erosion and runoff factors.",
    image: "/images/example-slope.webp",
  },
] as const;

const DemosIndex = () => {
  usePageTitle("Examples");
  return (
    <div className="atlas-app demo-page">
      <AppNav />
      <main id="main" className="demo-index">
        <div className="demo-index-head">
          <span className="editorial-kicker">Field casebook / Worked examples</span>
          <h1>Three places, three decisions</h1>
          <p>
            See what the data show, change one thing and compare. Every number is marked as an observation, a model estimate, an assumption or a what-if. None of them has been independently validated.
          </p>
        </div>
        <ol className="demo-cases">
          {CASES.map((c) => (
            <li key={c.to}>
              <Link to={c.to} className="demo-case-link">
                <img src={c.image} alt="" width={960} height={600} />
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
        <p className="demo-index-credit">
          Lot: City of New York, 2016, <a href={AERIAL_CREDIT.licenceHref}>{AERIAL_CREDIT.licence}</a>. Vineyard: contains modified Copernicus Sentinel data, processed by ESA. Outlines © OpenStreetMap contributors. The hillslope is a
          drawing, not a real place.
        </p>
        <section className="demo-index-foot">
          <h2>Using your own place</h2>
          <p>
            For a parking lot in the United States, <Link to="/brief">outline it and make a field brief</Link>. For a neighborhood anywhere, the <Link to="/analyze">Map studio</Link> reads today’s absorption, tests interventions and
            exports a report. You can’t analyze your own fields yet; the vineyard shows what that would involve.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
};

export default DemosIndex;
