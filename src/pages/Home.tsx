import { useState, type FormEvent } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { AppNav } from "@/components/AppNav";
import { LotStory } from "@/components/home/LotStory";
import { SiteFooter } from "@/components/SiteFooter";
import { usePageTitle } from "@/hooks/use-page-title";
import { SITE } from "@/lib/site";
import "@/styles/atlas.css";
import "@/styles/demos.css";
import "@/styles/site-brief.css";
import "@/styles/home.css";

const R5_URL = `${SITE.repoUrl}/blob/main/experiments/routing/R5-311-association-holdout/REPORT.md`;

/** What a visitor walks away with, shown as it comes off the printer. */
const TAKE = [
  { id: "brief", label: "The brief", text: "Runoff, cost ranges, open questions and a checklist, on one Letter page.", image: "/images/sheet-brief.webp", alt: "The printed Queens brief: plans of the lot today, with a rain garden and with permeable paving, over a table of runoff and cost, sources, open questions and a site checklist." },
  { id: "markup", label: "An aerial to mark up", text: "The lot at a true engineer’s scale, with its fall, high and low corners, and room for your pen.", image: "/images/sheet-markup.webp", alt: "The mark-up sheet: an aerial photograph of the lot with its outline, the direction it falls, a scale bar and a legend for marking drains and routes." },
  { id: "math", label: "The math", text: "Every step of the calculation, and a spreadsheet with working formulas to check it.", image: "/images/sheet-math.webp", alt: "The calculation sheet: each step from rain depth to runoff and cost, with its value for both options and how to get it." },
] as const;

function Take() {
  const [shown, setShown] = useState<(typeof TAKE)[number]["id"]>("brief");
  const sheet = TAKE.find((t) => t.id === shown)!;
  return (
    <section className="home-take" aria-labelledby="home-take-title">
      <div className="home-take-text">
        <p className="home-kicker">02 / From screen to field</p>
        <h2 id="home-take-title">Take it to the site</h2>
        <div className="home-take-list" role="radiogroup" aria-label="Show a page">
          {TAKE.map((t) => (
            <label key={t.id}>
              <input type="radio" name="home-take" checked={shown === t.id} onChange={() => setShown(t.id)} />
              <strong>{t.label}</strong>
              <span>{t.text}</span>
            </label>
          ))}
        </div>
        <p>
          <Link to="/demos/parking-lot/brief">Open all three for Queens</Link>
        </p>
      </div>
      <img key={sheet.id} src={sheet.image} alt={sheet.alt} width={1224} height={1584} loading="lazy" />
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
        <LotStory>
          <div className="home-pitch">
            <p className="home-kicker home-arrival-kicker">Urban field screening / Vers3Dynamics</p>
            <h1><span>How much rain</span> <span>could <em>your lot hold?</em></span></h1>
            <p>Compare runoff and cost for a rain garden or permeable paving. Bring a one-page brief to the site.</p>
            <form className="place-form" role="search" onSubmit={find}>
              <label htmlFor="home-find">Address or place in the United States</label>
              <div>
                <input id="home-find" value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="street-address" enterKeyHint="search" />
                <button type="submit">Find the lot</button>
                <Link className="home-example" to="/demos/parking-lot/brief">
                  Try a real example <ArrowRight aria-hidden="true" size={18} />
                </Link>
              </div>
            </form>
            <nav className="home-cities" aria-label="City studies">
              <span>Explore in 3D</span>
              <a href="/open-cities/index.html">New York City <ArrowUpRight aria-hidden="true" size={17} /></a>
              <Link to="/city">Washington, DC <ArrowUpRight aria-hidden="true" size={17} /></Link>
            </nav>
            <p className="home-aside">Free, with no account. <Link to="/drainage">Try a drainage study</Link></p>
          </div>
        </LotStory>

        <section className="home-thesis" aria-labelledby="home-thesis-title">
          <p className="home-kicker">01 / Places we already have</p>
          <div>
            <h2 id="home-thesis-title">The next possibility is beneath our feet.</h2>
            <p>Start with a real place. Compare a greener surface under the same modeled storm, then carry what the records leave open into your next site visit.</p>
            <Link to="/brief" className="home-text-link">Start with your lot <ArrowUpRight aria-hidden="true" size={19} /></Link>
          </div>
        </section>
        <section className="home-film" aria-labelledby="home-film-title">
          <a className="home-film-poster" href="/film/index.html" aria-label="Watch Where does the rain go?">
            <img src="/film/poster.webp" alt="" width={960} height={540} loading="lazy" />
          </a>
          <div>
            <p className="home-kicker home-film-kicker">Field film / 42 seconds</p>
            <h2 id="home-film-title">Where does the rain go?</h2>
            <p>From a single drop to the places we share. A film about the possibilities already beneath our feet.</p>
            <a href="/film/index.html">Watch the film <ArrowUpRight aria-hidden="true" size={17} /></a>
            <p className="home-film-credit">With thanks to William Zhu and the OpenCities contributors.</p>
          </div>
        </section>

        <Take />

        <section className="home-sites" aria-labelledby="home-sites-title">
          <div>
            <p className="home-kicker">03 / A portfolio of places</p>
            <h2 id="home-sites-title">Weigh every lot you have</h2>
            <p>Save a brief and it joins the others under one storm, with what the records leave open and what each visit found. A scenario changes only when a preparer and a reviewer both sign.</p>
            <p>
              <Link to="/sites">Open Sites</Link>
            </p>
          </div>
          <picture>
            <source media="(max-width: 860px)" srcSet="/images/sites-phone.webp" width={780} height={1200} />
            <img src="/images/sites.webp" width={2400} height={1350} loading="lazy" alt="The Sites page with two example lots, each with its plan, visit status, runoff kept out, cost and open questions under the first inch of rain." />
          </picture>
        </section>

        <section className="home-limits" aria-labelledby="home-limits-title">
          <div className="home-limits-heading">
            <p className="home-kicker">04 / Evidence boundary</p>
            <h2 id="home-limits-title">What it can’t tell you</h2>
          </div>
          <div>
            <p>
              The <Link to="/drainage">drainage study</Link> goes further. Test when water may pool, size a shared outlet, check local volume rules and compare field tests with a provider’s written guarantee.
            </p>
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

        <nav className="home-more" aria-label="The research behind it">
          <p className="home-kicker">05 / Open research</p>
          <h2>The research behind it</h2>
          <ul>
            <li>
              <Link to="/demos">Worked examples <ArrowUpRight aria-hidden="true" size={23} /></Link>
              <span>The Queens lot in full, a vineyard in Georgia and an eroding hillslope.</span>
            </li>
            <li>
              <Link to="/analyze">Map studio <ArrowUpRight aria-hidden="true" size={23} /></Link>
              <span>Whole neighborhoods: land cover, modeled storms and historical maps.</span>
            </li>
            <li>
              <a href={`${SITE.repoUrl}/blob/main/experiments/INDEX.md`}>Experiments <ArrowUpRight aria-hidden="true" size={23} /></a>
              <span>Every registered test, including the ones that failed.</span>
            </li>
          </ul>
        </nav>
      </main>
      <SiteFooter />
    </div>
  );
};

export default Home;
