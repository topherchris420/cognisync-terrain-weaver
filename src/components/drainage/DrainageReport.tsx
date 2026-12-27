import type { ReactNode } from "react";
import type { Determination } from "@/lib/drainage/code";
import { LABEL, type Design } from "@/lib/drainage/design";
import type { Assessment } from "@/lib/drainage/infiltration";
import type { Project } from "@/lib/drainage/project";
import { layoutId, MODEL_VERSION, type Draft } from "@/lib/drainage/record";
import type { StudyRuns } from "@/lib/drainage/storm";
import { sizeTreatments } from "@/lib/drainage/sizing";
import { CodeResults } from "./CodeReview";
import { area, duration, headline, LIMIT, moment, num, outlook, peak, smallStorm, volume } from "./display";
import { FloodChart } from "./FloodChart";
import { Balance, Recovery, ScenarioTable, Sizing, TreatmentTable } from "./HydraulicResults";
import { InfiltrationResults } from "./Infiltration";
import { RainSource } from "./StormControls";
import { ReadingComparison } from "./StormFile";

interface ReportProps {
  project: Project;
  draft: Draft;
  design: Design;
  assessment: Assessment;
  result: Determination;
  data: StudyRuns;
  today: string;
  imported: boolean;
  now: number;
}

function Sheet({ props, title, children, className }: { props: ReportProps; title: string; children: ReactNode; className?: string }) {
  const { project, today } = props;
  return (
    <section className={className}>
      <div className="dr-paper-title">
        <span>Mannahatta / {MODEL_VERSION}</span>
        <span>
          {today} · Layout {layoutId(project, props.design)}
        </span>
      </div>
      <h1>{title}</h1>
      <p>
        <strong>{project.site.name}</strong> · {area(project.areaFt2)} · {project.site.location}
      </p>
      {children}
      <p className="dr-paper-limit">
        Preliminary site study. Confirm assumptions, survey elevations and obtain professional and agency review before construction. No approval or
        warranty issued.
      </p>
    </section>
  );
}

/** Use the exact on-screen results, even if the visitor prints from a different view. */
export function DrainageReport(props: ReportProps) {
  const { project, draft, design: d, data, assessment, result, imported, now } = props;
  const { code: i, evidence: e, weather: w } = draft;
  const a = e.agreement;
  const r = data.proposal;
  const show = (v: string) => v.trim() || "________";
  return (
    <div className="dr-paper dr-report" hidden>
      <Sheet props={props} title="01 / Flood prediction" className={w || draft.localStorm ? "dr-rain-record" : undefined}>
        <p>
          {project.site.credit} {project.jurisdiction === "nyc" && "ODbL 1.0 · openstreetmap.org/copyright"}
        </p>
        <h2>
          {headline(r)} · {peak(r)} peak
        </h2>
        <p>
          {num(r.rainIn, 3)} in over {duration(r.durationMin)} ·{" "}
          {w ? "Forecast intervals" : draft.localStorm ? "Local intervals" : draft.pattern === "burst" ? "Half in middle fifth" : "Uniform"} ·{" "}
          {d.availablePct}% free storage · {d.blockedPct}% inlet blockage
        </p>
        <RainSource {...{ project, draft, imported, now }} />
        <p>
          {r.firstPondMin !== null && <>Peak at {moment(r.peakMin, w)}. </>}
          {r.firstAlertMin === null ? `Depth stays below ${d.alertIn} in.` : `Depth reaches ${d.alertIn} in at ${moment(r.firstAlertMin, w)}.`}{" "}
          {outlook(r, d, w)}
        </p>
        <FloodChart comparison={data} design={d} weather={w} paper />
        <ReadingComparison readings={data.readings} />
        <ScenarioTable data={data} />
        <p>
          Stress tests vary one assumption each. ≥ marks water spilling beyond the modeled low point. + indicates ongoing exceedance after 72 hours of
          recovery.
        </p>
        <p>
          {LIMIT} {smallStorm(r) && "TR-55 accuracy is lower below 0.5 in of runoff."}
        </p>
      </Sheet>
      <Sheet props={props} title="02 / Drainage design" className="dr-paper-design">
        <p>
          Garden · {d.gardenPct}% of lot plus {d.gardenRunon}% connected asphalt · {num(d.gardenDepth, 4)} in storage · {d.gardenDrain} ft³/s drain.
          <br />
          Paving · {d.pavingPct}% of lot plus {d.pavingRunon}% connected asphalt · {num(d.pavingDepth, 4)} in storage · {d.pavingDrain} ft³/s drain.
          <br />
          Treatments receive {d.capturePct}% of connected runoff with {d.availablePct}% of storage initially free.
        </p>
        <p>
          Pool {d.poolPct}% of lot at spill · base {d.poolBasePct}% of full pool · starts at {d.standingIn} in · concern at {d.alertIn} in · spill at{" "}
          {d.crestIn} in. Inlet {d.inletCfs} ft³/s before blockage. Full pipe {d.diameterIn} in at {d.slopePct}% slope, Manning’s n {d.roughness}.
          Downstream limit {d.outfallCfs} ft³/s.
        </p>
        <Sizing d={d} r={r} />
        {sizeTreatments(d, r.rainIn, project.areaFt2).map((s) => (
          <p key={s.id}>
            {LABEL[s.id]} with no release during rain ·{" "}
            {s.storageIn === null ? "no free storage" : <>{num(s.storageIn, 2)} in storage at current area</>}
            {s.areaPatch && <> or {num(s.proposedPct!, 3)}% of lot at current depth</>}.{!s.fits && " No area-only solution."}
          </p>
        ))}
        <Recovery run={r} />
        <div className="dr-paper-tables">
          <TreatmentTable run={r} />
          <Balance run={r} />
        </div>
        <p>
          {volume(r.bypass)} bypassed both cells. {volume(r.pondInflow)} reached the low point including treatment overflow.{" "}
          {r.cells.some((c) => c.stored > 1e-7) && <strong>Storage remains occupied after 72 hours.</strong>}
        </p>
        <p>
          One-minute increments of cumulative TR-55 CN 98 runoff. Direct rain enters each practice. Immediate delivery, underdrains first, level pool,
          free discharge. Totals include initial water. Confirm tailwater, losses, storage recovery and spill route.
        </p>
      </Sheet>
      <Sheet props={props} title="03 / Code checks">
        <CodeResults today={props.today} input={i} result={result} />
        <h3>Project records</h3>
        <p>
          Jurisdiction or rule ·{" "}
          {i.jurisdiction === "dc"
            ? "Washington, DC"
            : i.jurisdiction === "nyc"
              ? "New York City"
              : i.jurisdiction === "local"
                ? show(i.rule)
                : "Unspecified"}
          . Scope {i.scope ? "confirmed by preparer" : "unconfirmed"}. Credit source · {show(i.reference)}.
        </p>
        {(i.jurisdiction === "nyc" || i.jurisdiction === "dc") && (
          <p>
            Disturbed {show(i.disturbance)} ft² · impervious {show(i.impervious)} ft².
          </p>
        )}
        {i.jurisdiction === "dc" && (
          <p>
            Prior natural cover {i.preNatural} · compacted {show(i.compacted)} ft² · practice {show(i.bmp)} ft² · on-site {show(i.onSite)} gal ·
            off-site {show(i.offSite)} gal.
          </p>
        )}
        {i.jurisdiction === "dc" && i.peaks && (
          <p>
            100-year limit applies · {i.hundredApplies}. Use an independent 24-hour study. The 2-year limit uses pre-development conditions. The other
            limits use pre-project conditions.
          </p>
        )}
        {i.jurisdiction === "nyc" && (
          <p>
            New impervious {show(i.newImpervious)} ft² · contributing {show(i.contributing)} ft² · group {i.group} · managed {show(i.managed)} ft³ ·
            reduced {show(i.reduced)} ft³.
          </p>
        )}
        {i.jurisdiction === "local" && (
          <p>
            Minimum {show(i.target)} ft³ · eligible {show(i.managed)} ft³.
          </p>
        )}
        <h3>Before filing</h3>
        <ul className="dr-list">
          <li>Confirm the legal boundary, project class, common plan, easements, utilities and regulatory flood zone.</li>
          <li>Reconcile tributary areas, surveyed levels and safe overflow paths. Verify the receiving system and allowable discharge.</li>
          <li>
            Check current rule editions, exclusions, peak-flow limits and maintenance commitments with the authority. Attach its decision separately.
          </li>
        </ul>
      </Sheet>
      <Sheet props={props} title="04 / Field acceptance">
        <InfiltrationResults assessment={assessment} />
        {assessment.cells.map((c) => {
          const f = e[c.id];
          return (
            c.active && (
              <div className="dr-paper-record" key={c.id}>
                <h3>
                  {LABEL[c.id]} · {f.asBuilt ? "reported as built" : "as-built unconfirmed"}
                </h3>
                <p>
                  Report {show(f.report)} · test {show(f.date)} · valid through {show(f.validThrough)} · base {show(f.bottomPct)}% · safety factor{" "}
                  {show(f.factor)} · readings {show(f.readings)} in/h · {f.reviewed ? "review reported" : "review missing"}.
                </p>
                {!!c.problems.length && <p>No credit. Verify test dates and results, constraints and professional review.</p>}
              </div>
            )
          );
        })}
        <div className="dr-paper-record">
          <h3>Provider terms · {a.signed ? "signature reported by preparer" : "signature unconfirmed"}</h3>
          <p>
            Provider {show(a.provider)} · document {show(a.document)} · minimum {show(a.minimum)} in/h · {show(a.start)} through {show(a.end)}.
          </p>
          <p>Conditions · {a.conditions || "___________________________________________________________"}</p>
          <p>Remedy · {a.remedy || "______________________________________________________________"}</p>
        </div>
      </Sheet>
    </div>
  );
}
