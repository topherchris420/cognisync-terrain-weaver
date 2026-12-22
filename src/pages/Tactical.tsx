import { Link } from "react-router-dom";
import { AppNav } from "@/components/AppNav";
import { SiteFooter } from "@/components/SiteFooter";
import { usePageTitle } from "@/hooks/use-page-title";
import "@/styles/atlas.css";
import "@/styles/demos.css";
import "@/styles/sites.css";

/** Retired demo route: never turn arbitrary coordinates into invented hazards. */
export default function TacticalPage() {
  usePageTitle("Tactical map, retired");
  return (
    <div className="atlas-app demo-page">
      <AppNav />
      <main id="main" className="sites-page">
        <section className="sites-empty">
          <h1>This is not an emergency map</h1>
          <p>The Tactical demonstration made up its flow paths, hazard zones and telemetry, so we retired it.</p>
          <p>
            No completed simulation is loaded here. Coordinates in a link are not evidence of flooding, safe routes or available supplies. In the Map studio you can choose a place, inspect its inputs and run a design storm; any
            fallback terrain is labeled illustrative.
          </p>
          <div>
            <Link to="/analyze" className="demo-button">
              Open the Map studio
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
