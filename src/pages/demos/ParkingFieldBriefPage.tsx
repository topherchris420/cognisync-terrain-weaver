import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AppNav } from "@/components/AppNav";
import { SiteFooter } from "@/components/SiteFooter";
import { BriefWorkbench } from "@/components/brief/BriefWorkbench";
import { FixtureMessage } from "@/components/demos/DemoKit";
import { useFixture } from "@/components/demos/useDemo";
import { usePageTitle } from "@/hooks/use-page-title";
import { PARKING_FIXTURE_URL, type ParkingData } from "@/lib/agri/fixtures";
import { flushingSite } from "@/lib/agri/parkingFieldBrief";

const ParkingFieldBriefPage = () => {
  usePageTitle("Flushing field brief");
  const state = useFixture<ParkingData>(PARKING_FIXTURE_URL);
  const fixture = state.status === "ready" ? state.fixture : null;
  const site = useMemo(() => (fixture ? flushingSite(fixture) : null), [fixture]);

  return (
    <div className="atlas-app demo-page">
      <AppNav />
      <main id="main" className="field-page">
        <header className="field-page-head">
          <Link to="/demos/parking-lot" className="demo-back">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Queens parking lot
          </Link>
          <span className="editorial-kicker">Field brief / Flushing, Queens</span>
          <h1>Queens field brief</h1>
          <p>
            Compare two retrofits of one city lot under the same storm. Change one, see what moves, and print the page. Then <Link to="/brief">make one for your own lot</Link>.
          </p>
        </header>
        {fixture && site ? <BriefWorkbench site={site} provenance={fixture.provenance} /> : <FixtureMessage state={state} />}
      </main>
      <SiteFooter />
    </div>
  );
};

export default ParkingFieldBriefPage;
