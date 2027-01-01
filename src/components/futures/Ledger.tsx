import { useEffect, useState } from "react";
import { BASIS, STANDING, standingOf, type Claim, type Finding, type Stance, type Standing } from "@/lib/futures/evidence";
import { Sources } from "./sources";

/** Shape carries the meaning; colour repeats it. */
export function StandingMark({ standing }: { standing: Standing }) {
  return (
    <svg className={`fl-mark fl-mark-${standing}`} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.2" fill={standing === "supported" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" />
      {standing === "unresolved" && <path d="M8 1.8a6.2 6.2 0 0 1 0 12.4z" fill="currentColor" />}
      {standing === "contradicted" && <path d="M3.8 12.2 12.2 3.8" stroke="currentColor" strokeWidth="1.8" />}
    </svg>
  );
}

const STANCES: Array<{ id: Stance; title: string }> = [
  { id: "for", title: "For it" },
  { id: "against", title: "Against it" },
  { id: "limits", title: "Limits" },
];

function Findings({ title, findings }: { title: string; findings: Finding[] }) {
  return (
    <div>
      <h3>{title}</h3>
      {findings.length === 0 ? (
        <p className="fl-none">Nothing found.</p>
      ) : (
        <ul>
          {findings.map((f) => (
            <li key={f.text}>
              <p>{f.text}</p>
              <p className="fl-basis">{BASIS[f.basis]}. <Sources ids={f.sources} /></p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const FILTERS: Array<Standing | "all"> = ["all", "supported", "unresolved", "contradicted"];

export function Ledger({ claims }: { claims: Claim[] }) {
  const [filter, setFilter] = useState<Standing | "all">("all");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const standings = new Map(claims.map((c) => [c.id, standingOf(c.findings)]));
  const count = (f: Standing | "all") => (f === "all" ? claims.length : claims.filter((c) => standings.get(c.id) === f).length);

  // A number's link leads here: show that claim, opened, whatever the filter says.
  useEffect(() => {
    const follow = () => {
      const id = window.location.hash.replace("#claim-", "");
      if (!claims.some((c) => c.id === id)) return;
      setFilter("all");
      setOpen((now) => new Set(now).add(id));
      window.setTimeout(() => {
        const target = document.getElementById(`claim-${id}`);
        target?.scrollIntoView?.({ block: "start" });
        target?.querySelector("summary")?.focus({ preventScroll: true });
      }, 0);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [claims]);

  const toggle = (id: string, isOpen: boolean) =>
    setOpen((now) => {
      if (now.has(id) === isOpen) return now;
      const next = new Set(now);
      if (isOpen) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <>
      <fieldset className="fl-filter">
        <legend>Show</legend>
        {FILTERS.map((f) => (
          <label key={f}>
            <input type="radio" name="standing" value={f} checked={filter === f} onChange={() => setFilter(f)} />
            <span>{f !== "all" && <StandingMark standing={f} />}{f === "all" ? "All" : STANDING[f].label} ({count(f)})</span>
          </label>
        ))}
      </fieldset>
      <p className="fl-rule">{filter === "all" ? "Each standing is worked out from the findings by a fixed rule. Nobody picks it." : STANDING[filter].rule}</p>
      <div className="fl-claims">
        {claims.filter((c) => filter === "all" || standings.get(c.id) === filter).map((claim) => {
          const standing = standings.get(claim.id)!;
          return (
            <details key={claim.id} id={`claim-${claim.id}`} open={open.has(claim.id)} onToggle={(e) => toggle(claim.id, e.currentTarget.open)}>
              <summary>
                <span className="fl-claim-text">{claim.statement}</span>
                <span className="fl-claim-standing"><StandingMark standing={standing} /> {STANDING[standing].label}</span>
              </summary>
              <div className="fl-findings">
                {STANCES.map(({ id, title }) => <Findings key={id} title={title} findings={claim.findings.filter((f) => f.stance === id)} />)}
              </div>
              <div className="fl-assumed">
                <div>
                  <h3>Assumed</h3>
                  <ul>{claim.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
                </div>
                <div>
                  <h3>Not known</h3>
                  <p>{claim.unknown}</p>
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </>
  );
}
