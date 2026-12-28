import { useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { LotPlan } from "@/components/demos/LotPlan";
import { usePageTitle } from "@/hooks/use-page-title";
import { formatUsd } from "@/lib/agri/format";
import { drainageLink } from "@/lib/drainage/links";
import { briefQuery, buildBrief, formatArea, formatVolume, keptOut, PARKING_FIELD_OPTIONS, percent, readScenario, scenarioQuery, type BriefSite, type FieldScenario } from "@/lib/agri/parkingFieldBrief";
import { append, CHECKS, evidence, NOTE_MAX, readiness, siteStatus, STANDING_LABEL, type Change, type Check, type Conditions, type Finding, type Role, type SiteEvent, type SiteRecord, type SiteState } from "@/lib/agri/siteRecord";
import { putSite, rememberedName, rememberName, removeSite } from "@/lib/agri/sitesStore";
import { downloadSites } from "./SitesOverview";
import { NameField, scenarioRows, sentence, Status, when } from "./shared";

/** Records an event, and says why if it could not. */
type Log = (event: DistributiveOmit<SiteEvent, "by">) => Promise<string | null>;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

const FINDINGS: Array<{ id: Exclude<Finding, "open">; label: string }> = [
  { id: "ok", label: "Fine" },
  { id: "issue", label: "Problem" },
  { id: "na", label: "Doesn’t apply" },
];

/* --------------------------------------------------------------- visit */

function CheckItem({ check, state, conditions, log }: { check: Check; state: SiteState; conditions: Conditions | null; log: Log }) {
  const now = state.checks[check.id];
  const ready = readiness(state, check.id, conditions);
  const [finding, setFinding] = useState<Exclude<Finding, "open"> | null>(null);
  const [note, setNote] = useState("");
  const [count, setCount] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [redo, setRedo] = useState(false);
  const [busy, setBusy] = useState(false);
  const item = useRef<HTMLLIElement>(null);
  const done = now.finding !== "open" && !redo && finding === null;
  const id = `check-${check.id}`;

  const close = () => {
    setFinding(null);
    setNote("");
    setCount("");
    setProblem(null);
    setRedo(false);
  };
  const record = async () => {
    if (!finding || busy) return;
    setBusy(true);
    const typed = count.trim();
    const failed = await log({ kind: "checked", check: check.id, finding, note: note.trim(), ...(typed && { count: /^\d{1,4}$/.test(typed) ? Number(typed) : Number.NaN }) });
    setBusy(false);
    if (failed) return setProblem(failed);
    close();
    // The form that had focus is gone, so hand focus to what it recorded.
    item.current?.focus();
  };

  return (
    <li ref={item} tabIndex={-1} id={id} data-finding={done ? now.finding : undefined}>
      <div className="check-head">
        <h3>{check.label}</h3>
        <p>{check.task}</p>
      </div>
      {done ? (
        <div className="check-result">
          <p>
            <strong>{FINDINGS.find((f) => f.id === now.finding)!.label}.</strong> {now.count !== undefined && `Counted ${now.count} spaces. `}
            {now.note}
          </p>
          <small>
            {now.by}, {when(now.at!)}
          </small>
          <button type="button" className="sites-quiet" onClick={() => setRedo(true)}>
            Check again
          </button>
        </div>
      ) : (
        <>
          {ready.state === "blocked" && <p className="check-blocked">{ready.blockers.join(" ")}</p>}
          {conditions === "rain" && check.rain && ready.state === "ready" && <p className="check-now">{check.rain}</p>}
          <div className="check-choice" role="radiogroup" aria-label={`${check.label}: what did you find?`}>
            {FINDINGS.map((f) => (
              <label key={f.id}>
                <input type="radio" name={id} checked={finding === f.id} disabled={busy} onChange={() => setFinding(f.id)} />
                <span>{f.label}</span>
              </label>
            ))}
          </div>
          {finding && (
            <form
              className="check-form"
              onSubmit={(e) => {
                e.preventDefault();
                void record();
              }}
            >
              {now.finding !== "open" && (
                <p className="check-now">
                  Currently recorded: {FINDINGS.find((f) => f.id === now.finding)!.label}. {now.count !== undefined && `Counted ${now.count} spaces. `}
                  {now.note}
                </p>
              )}
              {check.id === "stalls" && finding !== "na" && (
                <div>
                  <label htmlFor={`${id}-count`}>Spaces counted</label>
                  <input id={`${id}-count`} value={count} disabled={busy} inputMode="numeric" autoComplete="off" onChange={(e) => setCount(e.target.value)} />
                </div>
              )}
              <div>
                <label htmlFor={`${id}-note`}>{finding === "issue" ? "What’s the problem?" : "Note, if you have one"}</label>
                <textarea id={`${id}-note`} value={note} disabled={busy} maxLength={NOTE_MAX} rows={2} onChange={(e) => setNote(e.target.value)} />
              </div>
              {problem && (
                <p role="alert" className="check-problem">
                  {problem}
                </p>
              )}
              <div className="check-actions">
                <button type="submit" className="demo-button" disabled={busy}>
                  Record
                </button>
                <button type="button" className="sites-quiet" disabled={busy} onClick={close}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </li>
  );
}

/* ------------------------------------------------------------- scenario */

/** Both options at this scenario, from the same function as the brief. */
function Outcome({ site, scenario }: { site: BriefSite; scenario: FieldScenario }) {
  const result = buildBrief(site, scenario);
  if (!result.ok) return <p>{result.problems.join(" ")}</p>;
  const { brief } = result;
  return (
    <ul className="site-outcome">
      {PARKING_FIELD_OPTIONS.map(({ id, label }) => {
        const o = brief.options.find((x) => x.id === id)!;
        const k = keptOut(brief, o);
        return (
          <li key={id}>
            <LotPlan ring={site.ring} practice={id === "edges" ? "bioretention" : "permeable"} share={o.allocation.footprintShare} grade={site.grade} label={`Schematic plan: ${label.toLowerCase()} on ${percent(o.allocation.footprintShare)} of the lot.`} />
            <span>{label}</span>
            <strong>{formatVolume(brief, k.central)} ft³</strong>
            <small>
              kept out of {formatVolume(brief, brief.baseline)} ft³, for about {formatUsd(o.cost.central)}
            </small>
          </li>
        );
      })}
    </ul>
  );
}

function Difference({ site, from, to }: { site: BriefSite; from: FieldScenario; to: FieldScenario }) {
  const after = scenarioRows(site, to);
  const changed = scenarioRows(site, from).flatMap(([label, value], i) => (value === after[i][1] ? [] : [[label, value, after[i][1]]]));
  return (
    <table className="site-difference">
      <thead>
        <tr>
          <td />
          <th scope="col">Agreed</th>
          <th scope="col">Proposed</th>
        </tr>
      </thead>
      <tbody>
        {changed.map(([label, before, now]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{before}</td>
            <td>{now}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function OpenChange({ site, change, name, log }: { site: BriefSite; change: Change; name: string; log: Log }) {
  const [alone, setAlone] = useState(false);
  const [busy, setBusy] = useState(false);
  const actOnChange: Log = async (event) => {
    if (busy) return null;
    setBusy(true);
    const failed = await log(event);
    setBusy(false);
    setProblem(failed);
    return failed;
  };
  const [problem, setProblem] = useState<string | null>(null);
  const roles: Array<{ id: Role; label: string }> = [
    { id: "preparer", label: "Preparer" },
    { id: "reviewer", label: "Reviewer" },
  ];
  const signedByMe = Object.values(change.signed).some((s) => s!.by.trim().toLowerCase() === name.trim().toLowerCase() && name.trim());
  return (
    <div className="site-change">
      <h3>A change is waiting for signatures</h3>
      <p>
        {change.by}: {change.reason}
      </p>
      <Difference site={site} from={change.from} to={change.to} />
      <h4>With the change</h4>
      <Outcome site={site} scenario={change.to} />
      <dl className="site-signatures">
        {roles.map(({ id, label }) => {
          const signed = change.signed[id];
          return (
            <div key={id}>
              <dt>{label}</dt>
              <dd>
                {signed ? (
                  <>
                    <strong>{signed.by}</strong> <small>{when(signed.at)}</small>
                  </>
                ) : (
                  <button type="button" className="demo-button" disabled={busy} onClick={() => void actOnChange({ kind: "signed", change: change.id, role: id, ...(alone && { alone }) })}>
                    Sign as {label.toLowerCase()}
                  </button>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      {signedByMe && (
        <label className="site-alone">
          <input type="checkbox" checked={alone} disabled={busy} onChange={(e) => setAlone(e.target.checked)} />I work alone, so I’m signing as both. The log will say so.
        </label>
      )}
      {problem && (
        <p role="alert" className="check-problem">
          {problem}
        </p>
      )}
      <button type="button" className="sites-quiet" disabled={busy} onClick={() => void actOnChange({ kind: "withdrawn", change: change.id })}>
        Withdraw the change
      </button>
    </div>
  );
}

function Propose({ site, agreed, wanted, log, onDone }: { site: BriefSite; agreed: FieldScenario; wanted: FieldScenario; log: Log; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const propose = async () => {
    if (busy) return;
    setBusy(true);
    const failed = await log({ kind: "proposed", change: crypto.randomUUID?.() ?? String(Date.now()), scenario: wanted, reason: reason.trim() });
    setBusy(false);
    if (failed) setProblem(failed);
    else onDone();
  };
  return (
    <form
      className="site-change"
      onSubmit={(e) => {
        e.preventDefault();
        void propose();
      }}
    >
      <h3>Propose this change</h3>
      <Difference site={site} from={agreed} to={wanted} />
      <label htmlFor="change-reason">Why change it?</label>
      <textarea id="change-reason" value={reason} disabled={busy} maxLength={NOTE_MAX} rows={2} onChange={(e) => setReason(e.target.value)} />
      {problem && (
        <p role="alert" className="check-problem">
          {problem}
        </p>
      )}
      <div className="check-actions">
        <button type="submit" className="demo-button" disabled={busy}>
          Propose the change
        </button>
        <button type="button" className="sites-quiet" disabled={busy} onClick={onDone}>
          Don’t propose it
        </button>
      </div>
    </form>
  );
}

/* ----------------------------------------------------------------- page */

const CONDITIONS: Array<{ id: Conditions; label: string }> = [
  { id: "dry", label: "Dry" },
  { id: "rain", label: "Raining" },
  { id: "snow", label: "Snow" },
];

export function SiteDetail({ record, state }: { record: SiteRecord; state: SiteState }) {
  const { site } = record;
  usePageTitle(site.name);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [name, setName] = useState(rememberedName);
  const [nameMissing, setNameMissing] = useState(false);
  const [conditions, setConditions] = useState<Conditions | null>(null);
  const [removing, setRemoving] = useState<SiteRecord | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const scenarioTitle = useRef<HTMLHeadingElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const log: Log = async (event) => {
    if (!name.trim()) {
      setNameMissing(true);
      document.getElementById("site-name")?.focus();
      return "Add your name above first.";
    }
    const added = append(record, { ...event, by: name.trim() } as SiteEvent, new Date());
    if (!added.ok) return added.problem;
    const failed = await putSite(added.record);
    if (!failed && event.kind !== "checked") scenarioTitle.current?.focus();
    return failed;
  };
  const rename = (v: string) => {
    setName(v);
    rememberName(v.trim());
    if (v.trim()) setNameMissing(false);
  };

  const wanted = useMemo(() => (params.has("garden") ? readScenario(params) : null), [params]);
  const open = state.changes.find((c) => c.status === "open");
  const proposing = wanted && !open && scenarioQuery(wanted) !== scenarioQuery(state.scenario) && buildBrief(site, wanted).ok;
  const left = CHECKS.filter((c) => state.checks[c.id].finding === "open").length;
  const briefUrl = `${site.path}?${briefQuery(site, state.scenario)}`;
  const agreed = buildBrief(site, state.scenario);

  return (
    <main id="main" className="sites-page site-detail">
      <Link to="/sites" className="demo-back">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        All sites
      </Link>
      <header className="sites-head">
        <div>
          <p className="editorial-kicker">Field portfolio / Site visit</p>
          <h1>{site.name}</h1>
          <p>
            {site.location}. {formatArea(site.areaM2)}. <Status status={siteStatus(state)} />
          </p>
        </div>
        <Link to={briefUrl} className="demo-button">
          Open the brief
        </Link>
      </header>

      <div className="site-columns">
        <section aria-labelledby="site-visit">
          <h2 id="site-visit">The visit</h2>
          <p className="site-lede">{left === 0 ? "Every check has an answer." : `${left} ${left === 1 ? "check" : "checks"} to go.`}</p>
          <div className="site-visit-set">
            <NameField id="site-name" value={name} onChange={rename} missing={nameMissing} />
            <div className="check-choice" role="radiogroup" aria-label="On the ground today">
              {CONDITIONS.map((c) => (
                <label key={c.id}>
                  <input type="radio" name="site-conditions" checked={conditions === c.id} onChange={() => setConditions(c.id)} />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
          </div>
          <ol className="site-checks">
            {CHECKS.map((c) => (
              <CheckItem key={c.id} check={c} state={state} conditions={conditions} log={log} />
            ))}
          </ol>
        </section>

        <div>
          <section aria-labelledby="site-scenario">
            <h2 id="site-scenario" ref={scenarioTitle} tabIndex={-1}>{proposing || open ? "The scenario" : "The agreed scenario"}</h2>
            {open ? (
              <OpenChange site={site} change={open} name={name} log={log} />
            ) : proposing ? (
              <Propose site={site} agreed={state.scenario} wanted={wanted} log={log} onDone={() => setParams({}, { replace: true })} />
            ) : (
              <>
                <Outcome site={site} scenario={state.scenario} />
                {agreed.ok && <p className="site-small">
                  Study drainage separately with the <Link to={drainageLink(agreed.brief)}>rain garden</Link> or <Link to={drainageLink(agreed.brief, "permeable")}>permeable paving</Link>. Site notes stay here.
                </p>}
                <dl className="site-facts">
                  {scenarioRows(site, state.scenario).map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="site-small">
                  To change it, <Link to={briefUrl}>adjust the brief</Link> and choose “Propose this change”. It takes effect when a preparer and a reviewer have both signed.
                </p>
              </>
            )}
          </section>

          <section aria-labelledby="site-evidence">
            <h2 id="site-evidence">What the numbers stand on</h2>
            <dl className="site-evidence">
              {evidence(record, state).map((e) => (
                <div key={e.id} data-standing={e.standing}>
                  <dt>{e.label}</dt>
                  <dd>
                    {e.text} <span>{STANDING_LABEL[e.standing]}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="site-log">
            <h2 id="site-log">The log</h2>
            <ol className="site-log">
              {[...record.log].reverse().map((entry) => (
                <li key={entry.hash}>
                  <p>
                    <strong>{entry.event.by}</strong> {sentence(entry)}
                  </p>
                  <small>{when(entry.at)}</small>
                </li>
              ))}
            </ol>
            <p className="site-small">Entries are only ever added. Each is sealed to the one before, so an edit made outside this page is noticed. Names are typed, not verified, and a signature here is not a professional seal.</p>
          </section>
        </div>
      </div>

      <footer className="site-end">
        <p>Pre-feasibility screening. Not a drainage design, flood prediction, code-compliance determination or infiltration guarantee. A finished checklist does not mean the lot is suitable.</p>
        <div>
          <button type="button" className="sites-quiet" onClick={() => downloadSites([record])}>
            Download this lot
          </button>
          {removing ? (
            <span role="group" aria-label={`Remove ${site.name}?`}>
              Remove {site.name} and its log from this device?{" "}
              <button
                type="button"
                className="sites-quiet"
                disabled={removeBusy}
                onClick={async () => {
                  setRemoveBusy(true);
                  const failed = await removeSite(removing);
                  setRemoveBusy(false);
                  if (failed) { setProblem(failed); setRemoving(null); }
                  else navigate("/sites");
                }}
              >
                Remove it
              </button>
              <button type="button" className="sites-quiet" disabled={removeBusy} onClick={() => setRemoving(null)}>
                Keep it
              </button>
            </span>
          ) : (
            <button type="button" className="sites-quiet" onClick={() => setRemoving(record)}>
              Remove this lot
            </button>
          )}
        </div>
        {problem && <p role="alert">{problem}</p>}
      </footer>
    </main>
  );
}
