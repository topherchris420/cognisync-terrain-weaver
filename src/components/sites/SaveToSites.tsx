import { useState } from "react";
import { Link } from "react-router-dom";
import { scenarioQuery, type BriefSite, type FieldScenario } from "@/lib/agri/parkingFieldBrief";
import { readRecord, saveSite, siteId } from "@/lib/agri/siteRecord";
import { putSite, rememberedName, rememberName, useSites } from "@/lib/agri/sitesStore";
import { NameField } from "./shared";
import "@/styles/sites.css";

/** Keeps this lot on the device, or, once it is kept, carries a changed scenario over as a proposal. */
export function SaveToSites({ site, scenario, blocked }: { site: BriefSite; scenario: FieldScenario; blocked: string | null }) {
  const { records } = useSites();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [name, setName] = useState(rememberedName);
  const [missing, setMissing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const id = siteId(site);
  const record = records.find((r) => r.id === id);
  const read = record && readRecord(record);

  if (read?.ok) {
    const same = scenarioQuery(read.state.scenario) === scenarioQuery(scenario);
    const waiting = read.state.changes.some((c) => c.status === "open");
    return (
      <div className="save-site">
        <p>
          {same ? "This is the agreed scenario for this lot in Sites." : waiting ? "This lot is in Sites, with a change waiting for signatures." : "This differs from the scenario agreed in Sites."}{" "}
          <Link to={same || waiting || blocked ? `/sites/${id}` : `/sites/${id}?${scenarioQuery(scenario)}`}>{same || waiting || blocked ? "Open it in Sites" : "Propose this change"}</Link>
        </p>
      </div>
    );
  }

  const save = async () => {
    if (busy) return;
    const by = name.trim();
    if (!by) {
      setMissing(true);
      return;
    }
    const saved = saveSite(site, scenario, by, new Date());
    setBusy(true);
    const failed = saved.ok ? await putSite(saved.record) : saved.problem;
    setProblem(failed);
    if (!failed) rememberName(by);
    setBusy(false);
  };
  return (
    <form
      className="save-site"
      onSubmit={(e) => {
        e.preventDefault();
        if (asking || name.trim()) void save();
        else setAsking(true);
      }}
    >
      {asking && (
        <NameField
          id="save-site-name"
          value={name}
          onChange={(v) => {
            setName(v);
            setMissing(false);
          }}
          missing={missing}
        />
      )}
      <button type="submit" className="save-site-button" disabled={busy || Boolean(blocked)}>
        Save to Sites
      </button>
      <p role={problem ? "alert" : undefined}>{problem ?? "Compare it with your other lots and record the visit. Kept on this device only."}</p>
    </form>
  );
}
