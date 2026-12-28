import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Choice } from "@/components/demos/DemoKit";
import { LotPlan } from "@/components/demos/LotPlan";
import { usePageTitle } from "@/hooks/use-page-title";
import { PARKING_FIXTURE_URL, type Fixture, type ParkingData } from "@/lib/agri/fixtures";
import { formatUsd } from "@/lib/agri/format";
import { flushingSite, formatArea, formatStormDepth, formatVolume, OWN_STORM_IN, PARKING_FIELD_OPTIONS, percent, readTyped, REFERENCE_SCENARIO, type FieldOptionId } from "@/lib/agri/parkingFieldBrief";
import { MM_PER_INCH } from "@/lib/agri/runoff";
import { figures, flags, nextSteps, readRecord, saveSite, sitesFile, siteStatus, type Conditions, type Flag, type SiteFigures, type SiteRecord, type SiteState, type SiteStatus } from "@/lib/agri/siteRecord";
import { importSites, putSite } from "@/lib/agri/sitesStore";
import { downloadTextFile, exportFilename } from "@/lib/geo";
import { kept, perCubicFoot, Status } from "./shared";

interface Row {
  record: SiteRecord;
  state: SiteState;
  status: SiteStatus;
  flags: Flag[];
  figures: SiteFigures | null;
}

type SortKey = "saved" | "name" | "kept" | "cost" | "value" | "open";
/** Lots without a figure go last whichever way the column runs. */
const SORTS: Record<SortKey, (r: Row) => number | string | null> = {
  saved: () => 0,
  name: (r) => r.record.site.name.toLowerCase(),
  kept: (r) => (r.figures ? -r.figures.keptM3 : null),
  cost: (r) => r.figures?.costUsd ?? null,
  value: (r) => r.figures?.usdPerM3 ?? null,
  open: (r) => r.flags.length,
};

function sorted(rows: Row[], key: SortKey): Row[] {
  const by = SORTS[key];
  return [...rows].sort((a, b) => {
    const [x, y] = [by(a), by(b)];
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

export function downloadSites(records: SiteRecord[]) {
  downloadTextFile(exportFilename("mannahatta-sites", "json"), sitesFile(records), "application/json");
}

/** Nobody has saved a lot here yet. */
function Empty({ onError }: { onError: (problem: string) => void }) {
  const [busy, setBusy] = useState(false);
  const tryQueens = async () => {
    setBusy(true);
    try {
      const fixture = (await (await fetch(PARKING_FIXTURE_URL)).json()) as Fixture<ParkingData>;
      const saved = saveSite(flushingSite(fixture), REFERENCE_SCENARIO, "Example", new Date());
      const problem = saved.ok ? await putSite(saved.record) : saved.problem;
      if (problem) onError(problem);
    } catch {
      onError("The Queens example did not load. Check your connection and try again.");
    }
    setBusy(false);
  };
  return (
    <section className="sites-empty">
      <h2>No lots saved yet</h2>
      <p>Make a brief and choose “Save to Sites”. Each lot you save is compared here under the same storm, and keeps what its visit found.</p>
      <div>
        <Link to="/brief" className="demo-button">
          Start a brief
        </Link>
        <button type="button" className="sites-quiet" disabled={busy} onClick={() => void tryQueens()}>
          Try it with the Queens lot
        </button>
      </div>
    </section>
  );
}

const CONDITIONS: Array<{ id: Conditions; label: string }> = [
  { id: "dry", label: "Dry" },
  { id: "rain", label: "Raining" },
  { id: "snow", label: "Snow on the ground" },
];

function Today({ rows }: { rows: Row[] }) {
  const [conditions, setConditions] = useState<Conditions | null>(null);
  const steps = nextSteps(rows, conditions);
  const lots = [...new Set(steps.map((s) => s.record.id))];
  return (
    <section className="sites-today" aria-labelledby="sites-today-title">
      <div>
        <h2 id="sites-today-title">Going out today?</h2>
        <Choice<Conditions> name="conditions" legend="On the ground" value={conditions as Conditions} onChange={setConditions} options={CONDITIONS} />
      </div>
      {conditions === null ? (
        <p>Say what it’s like outside to see which checks are worth the trip, on every lot.</p>
      ) : steps.length === 0 ? (
        <p role="status">Nothing left to check in these conditions.</p>
      ) : (
        <ol role="status">
          {lots.map((id) => {
            const mine = steps.filter((s) => s.record.id === id);
            const best = mine.filter((s) => s.why);
            return (
              <li key={id}>
                <Link to={`/sites/${id}`}>{mine[0].record.site.name}</Link>
                <span>{mine.map((s) => s.check.label).join(", ")}</span>
                {best.length > 0 && <small>{best.map((s) => s.why).join(" ")}</small>}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function Files({ records, onNote }: { records: SiteRecord[]; onNote: (note: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const add = async (file: File) => {
    let result: Awaited<ReturnType<typeof importSites>>;
    try {
      result = await importSites(await file.text());
    } catch {
      return onNote("That file could not be read. No lots were changed.");
    }
    if (!result.ok) return onNote(result.problem);
    const { merge } = result;
    const said = [
      merge.added.length && `Added ${merge.added.join(", ")}.`,
      merge.updated.length && `Brought ${merge.updated.join(", ")} up to date.`,
      merge.apart.length && `${merge.apart.join(", ")} has different entries here and in the file, so yours was kept.`,
    ].filter(Boolean);
    onNote(said.join(" ") || "Everything in that file is already here.");
  };
  return (
    <div className="sites-files">
      {records.length > 0 && (
        <button type="button" className="sites-quiet" onClick={() => downloadSites(records)}>
          Download these lots
        </button>
      )}
      <button type="button" className="sites-quiet" onClick={() => input.current?.click()}>
        Add lots from a file
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-label="Sites file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void add(file);
        }}
      />
    </div>
  );
}

export function SitesOverview({ records }: { records: SiteRecord[] }) {
  usePageTitle("Sites");
  const [option, setOption] = useState<FieldOptionId>("edges");
  const [stormId, setStormId] = useState<"inch" | "own">("inch");
  const [depth, setDepth] = useState("");
  const [sort, setSort] = useState<SortKey>("saved");
  const [note, setNote] = useState<string | null>(null);

  const ownIn = readTyped(depth);
  const depthOk = ownIn >= OWN_STORM_IN.min && ownIn <= OWN_STORM_IN.max;
  const rows = useMemo(
    () =>
      records.flatMap((record): Row[] => {
        const read = readRecord(record);
        if (!read.ok) return [];
        const { state } = read;
        return [{ record, state, status: siteStatus(state), flags: flags(record, state), figures: figures(record.site, state.scenario, option, stormId === "own" ? { stormId, ownIn } : { stormId }) }];
      }),
    [records, option, stormId, ownIn]
  );
  const shown = sorted(rows, sort);
  const most = Math.max(...rows.map((r) => r.figures?.keptM3 ?? 0));
  const label = PARKING_FIELD_OPTIONS.find((o) => o.id === option)!.label;
  const head = (key: SortKey, text: string, hint?: string) => (
    <th scope="col" aria-sort={sort === key ? "ascending" : undefined}>
      <button type="button" onClick={() => setSort(sort === key ? "saved" : key)}>
        {text}
      </button>
      {hint && <small>{hint}</small>}
    </th>
  );

  return (
    <main id="main" className="sites-page">
      <header className="sites-head">
        <div>
          <p className="editorial-kicker">Field portfolio / Local records</p>
          <h1>Sites</h1>
          <p>Every lot you’re weighing, under one storm. Saved on this device only: nothing is uploaded, and clearing the browser clears them, so download a copy. Reload older open Sites tabs before saving changes.</p>
        </div>
        <Files records={records} onNote={setNote} />
      </header>
      {note && (
        <p className="sites-note" role="status">
          {note}
        </p>
      )}
      {rows.length === 0 ? (
        <Empty onError={setNote} />
      ) : (
        <>
          <section className="sites-bar" aria-label="The same for every lot">
            <Choice<FieldOptionId> name="sites-option" legend="Compare" value={option} onChange={setOption} options={PARKING_FIELD_OPTIONS.map(({ id, label }) => ({ id, label }))} />
            <Choice<"inch" | "own"> name="sites-storm" legend="Under" value={stormId} onChange={setStormId} options={[{ id: "inch", label: "The first inch of rain" }, { id: "own", label: "Your own depth" }]} />
            {stormId === "own" && (
              <div className="sites-depth">
                <label htmlFor="sites-depth">Rain depth, inches</label>
                <input id="sites-depth" value={depth} inputMode="decimal" autoComplete="off" onChange={(e) => setDepth(e.target.value)} aria-invalid={!depthOk} aria-describedby="sites-depth-hint" />
                <p id="sites-depth-hint">{depthOk ? formatStormDepth(ownIn * MM_PER_INCH) : `From ${OWN_STORM_IN.min} to ${OWN_STORM_IN.max} inches.`}</p>
              </div>
            )}
          </section>
          <table className="sites-table">
            <caption className="sr-only">Saved lots compared. Choose a column heading to sort by it.</caption>
            <thead>
              <tr>
                {head("name", "Lot")}
                {head("kept", `${label} keeps out`)}
                {head("cost", "Cost", "Construction only")}
                {head("value", "Per ft³ kept out", "In this storm")}
                {head("open", "Open questions")}
              </tr>
            </thead>
            <tbody>
              {shown.map(({ record, state, status, flags: open, figures: f }) => (
                <tr key={record.id}>
                  <th scope="row">
                    <Link to={`/sites/${record.id}`}>
                      <span className="sites-plan">
                        <LotPlan ring={record.site.ring} practice={option === "edges" ? "bioretention" : "permeable"} share={(option === "edges" ? state.scenario.edgesPct : state.scenario.permeablePct) / 100} grade={record.site.grade} label="" />
                      </span>
                      <span>
                        <strong>{record.site.name}</strong>
                        <small>{formatArea(record.site.areaM2)}</small>
                        <Status status={status} />
                      </span>
                    </Link>
                  </th>
                  {f ? (
                    <>
                      <td data-label={`${label} keeps out`}>
                        <b>{kept(f)}</b>
                        <small>
                          {percent(f.share)} of {formatVolume(f.brief, f.brief.baseline)} ft³
                        </small>
                        <span className="sites-bar-track" aria-hidden="true">
                          <span style={{ width: `${(100 * f.keptM3) / most}%` }} />
                        </span>
                      </td>
                      <td data-label="Cost">
                        <b>{formatUsd(f.costUsd)}</b>
                        <small>{option === "edges" ? state.scenario.edgesPct : state.scenario.permeablePct}% of the lot</small>
                      </td>
                      <td data-label="Per ft³ kept out">
                        <b>{perCubicFoot(f)}</b>
                      </td>
                    </>
                  ) : (
                    <td colSpan={3} className="sites-none">
                      No figures for this storm.
                    </td>
                  )}
                  <td data-label="Open questions">
                    {open.length === 0 ? (
                      <small>None on record</small>
                    ) : (
                      <ul>
                        {open.slice(0, 3).map((q) => (
                          <li key={q.text} data-from={q.from}>
                            {q.text}
                          </li>
                        ))}
                        {open.length > 3 && <li>{open.length - 3} more</li>}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="sites-limit">
            Model estimates for pre-feasibility screening, from the same calculation as each brief. Not a drainage design, flood prediction, code-compliance determination or infiltration guarantee. “Checks done” means the visit list is
            finished, not that a lot is suitable.
          </p>
          <Today rows={rows} />
        </>
      )}
    </main>
  );
}
