import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AppNav } from "@/components/AppNav";
import { SiteDetail } from "@/components/sites/SiteDetail";
import { SitesOverview } from "@/components/sites/SitesOverview";
import { SiteFooter } from "@/components/SiteFooter";
import { readRecord } from "@/lib/agri/siteRecord";
import { forgetSites, storedText, useSites } from "@/lib/agri/sitesStore";
import { downloadTextFile, exportFilename } from "@/lib/geo";
import "@/styles/atlas.css";
import "@/styles/demos.css";
import "@/styles/parking-field-brief.css";
import "@/styles/sites.css";

const Message = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <main id="main" className="sites-page">
    <section className="sites-empty">
      <h1>{title}</h1>
      {children}
    </section>
  </main>
);

const SitesPage = () => {
  const { id } = useParams();
  const { records, problem } = useSites();
  const record = records.find((r) => r.id === id);
  const read = useMemo(() => (record ? readRecord(record) : null), [record]);
  const stored = problem ? storedText() : "";
  const [deleteProblem, setDeleteProblem] = useState<string | null>(null);
  return (
    <div className="atlas-app demo-page">
      <AppNav />
      {problem ? (
        <Message title="Saved lots can’t be opened">
          <p role="alert">{problem}</p>
          {stored && (
            <div>
              <button type="button" className="demo-button" onClick={() => downloadTextFile(exportFilename("mannahatta-sites-unread", "json"), stored, "application/json")}>
                Download what is stored
              </button>
              <button type="button" className="sites-quiet" onClick={async () => setDeleteProblem(await forgetSites(stored))}>
                Delete it and start again
              </button>
              {deleteProblem && <p role="alert">{deleteProblem}</p>}
            </div>
          )}
        </Message>
      ) : !id ? (
        <SitesOverview records={records} />
      ) : record && read?.ok ? (
        <SiteDetail key={record.id} record={record} state={read.state} />
      ) : (
        <Message title="That lot isn’t saved here">
          <p>Lots are kept on the device that saved them. Ask whoever sent the link to download the lot, then add their file on the Sites page.</p>
          <div>
            <Link to="/sites" className="demo-button">
              All sites
            </Link>
          </div>
        </Message>
      )}
      <SiteFooter />
    </div>
  );
};

export default SitesPage;
