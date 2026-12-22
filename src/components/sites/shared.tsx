import { formatUsd } from "@/lib/agri/format";
import { formatStormDepth, formatVolume, siteStorms, type BriefSite, type FieldScenario, type SiteStormId } from "@/lib/agri/parkingFieldBrief";
import { MM_PER_INCH } from "@/lib/agri/runoff";
import { checkById, NAME_MAX, STATUS_LABEL, type LogEntry, type SiteFigures, type SiteStatus } from "@/lib/agri/siteRecord";

const FT3_PER_M3 = 1 / 0.3048 ** 3;

export const kept = (f: SiteFigures): string => `${formatVolume(f.brief, f.keptM3)} ft³`;
export const perCubicFoot = (f: SiteFigures): string => `${formatUsd(f.usdPerM3 / FT3_PER_M3)}/ft³`;

export const when = (iso: string): string => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

/** Status by shape as well as words, so it reads in grayscale and at a glance. */
export function Status({ status }: { status: SiteStatus }) {
  return (
    <span className="site-status" data-status={status}>
      {STATUS_LABEL[status]}
    </span>
  );
}

/** A scenario as rows of words, for setting one beside another. */
export function scenarioRows(site: BriefSite, s: FieldScenario): Array<[string, string]> {
  const cost = (v: number | undefined) => (v === undefined ? "Published range" : `$${v}/ft²`);
  const storm = () => {
    if (s.stormId === "own") return `${formatStormDepth((s.ownIn ?? Number.NaN) * MM_PER_INCH)}, ${s.ownBasis ?? "entered by the preparer"}`;
    const known = siteStorms(site)[s.stormId as SiteStormId];
    return `${known.label}, ${formatStormDepth(known.mm)}`;
  };
  return [
    ["Storm", storm()],
    ["Rain garden", `${s.edgesPct}% of the lot`],
    ["Permeable paving", `${s.permeablePct}% of the lot`],
    ["Rain garden cost", cost(s.gardenCost)],
    ["Paving cost", cost(s.pavingCost)],
  ];
}

/** One log entry as a sentence that follows the person's name. */
export function sentence({ event }: LogEntry): string {
  switch (event.kind) {
    case "saved":
      return "saved the lot and its first scenario.";
    case "checked": {
      const label = checkById(event.check).label.toLowerCase();
      const did = { ok: `marked ${label} as fine.`, issue: `found a problem with ${label}.`, na: `marked ${label} as not applying.`, open: `reopened ${label}.` }[event.finding];
      return [did, event.count === undefined ? "" : `Counted ${event.count} spaces.`, event.note].filter(Boolean).join(" ");
    }
    case "proposed":
      return `proposed a change. ${event.reason}`;
    case "signed":
      return `signed the change as ${event.role}${event.alone ? ", working alone" : ""}.`;
    case "withdrawn":
      return "withdrew the change.";
  }
}

export function NameField({ id, value, onChange, missing }: { id: string; value: string; onChange: (v: string) => void; missing?: boolean }) {
  return (
    <div className="site-name-field">
      <label htmlFor={id}>Your name, for the log</label>
      <input id={id} value={value} maxLength={NAME_MAX} autoComplete="name" onChange={(e) => onChange(e.target.value)} aria-invalid={missing || undefined} aria-describedby={missing ? `${id}-missing` : undefined} />
      {missing && (
        <p id={`${id}-missing`} role="alert">
          Add your name first. It is kept on this device.
        </p>
      )}
    </div>
  );
}
