import { LABEL, type Design } from "@/lib/drainage/design";
import type { Assessment, Evidence } from "@/lib/drainage/infiltration";
import type { Project } from "@/lib/drainage/project";
import { layoutId } from "@/lib/drainage/record";
import { area, num } from "./display";

interface Props {
  project: Project;
  design: Design;
  assessment: Assessment;
  evidence: Evidence;
  today: string;
}

/** A blank, unsigned schedule for a provider. Do not copy field reports,
 * provider identities, inspection results, decisions or private notes here. */
export function ProviderSchedule({ project, design, assessment, evidence, today }: Props) {
  const active = assessment.cells.filter((c) => c.active);
  if (!active.length) return null;
  const common = active.every((c) => c.target !== null) ? Math.max(...active.map((c) => c.target!)) : null;
  return (
    <div className="dr-paper dr-provider" hidden>
      <div className="dr-paper-title">
        <span>Mannahatta / Provider worksheet</span>
        <span>
          {today} · Layout {layoutId(project, design)}
        </span>
      </div>
      <h1>Infiltration performance schedule</h1>
      <p>
        <strong>{project.site.name}</strong> · {project.site.location} · {area(project.areaFt2)}
      </p>
      <p>
        For provider and owner review. Attach the agreed schedule, final drawings and test protocol to a separate signed agreement. This worksheet
        alone creates no warranty.
      </p>
      <table className="dr-table">
        <caption>Proposed acceptance targets for native soil at the installed base</caption>
        <thead>
          <tr>
            <th scope="col">Treatment</th>
            <th scope="col">Footprint</th>
            <th scope="col">Water depth</th>
            <th scope="col">Active base</th>
            <th scope="col">Factor</th>
            <th scope="col">Goal</th>
            <th scope="col">Test floor</th>
          </tr>
        </thead>
        <tbody>
          {active.map((c) => (
            <tr key={c.id}>
              <th scope="row">{LABEL[c.id]}</th>
              <td>{area((project.areaFt2 * design[`${c.id}Pct`]) / 100)}</td>
              <td>{num(design[`${c.id}Depth`], 3)} in</td>
              <td>{c.target !== null ? evidence[c.id].bottomPct + "%" : "Review"}</td>
              <td>{c.target !== null ? evidence[c.id].factor : "Review"}</td>
              <td>{c.goalHours} h</td>
              <td>{c.target === null ? "Review" : num(c.target, 3) + " in/h"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {common === null ? (
          "Confirm the effective area, factor and feasibility of each target with the designer."
        ) : (
          <>
            To meet the planning goals with one minimum across these bases, review a measured floor of <strong>{num(common, 3)} in/h</strong> or
            higher.
          </>
        )}{" "}
        Confirm field coverage, groundwater, bedrock, contamination, liner constraints and long-term maintenance.
      </p>
      <h2>Provider commitment for the attached agreement</h2>
      <p>
        Enter the minimum stabilized native-soil infiltration rate at every covered base. Compare the slowest result at each base. Exclude underdrain
        discharge. Specify retesting after repairs and whenever a result falls below the agreed minimum.
      </p>
      <div className="dr-write">
        <span>Owner and property address</span>
      </div>
      <div className="dr-write">
        <span>Provider legal name and contact</span>
      </div>
      <div className="dr-write">
        <span>Agreement and drawing revision</span>
      </div>
      <div className="dr-write">
        <span>Agreed minimum (in/h)</span>
        <span>Start</span>
        <span>Expiry</span>
      </div>
      <div className="dr-write">
        <span>Test method, locations and independent tester</span>
      </div>
      <div className="dr-write">
        <span>Inspection, maintenance and retest schedule</span>
      </div>
      <div className="dr-write">
        <span>Covered work, exclusions and notice period</span>
      </div>
      <div className="dr-write">
        <span>Remedy, completion deadline and costs</span>
      </div>
      <div className="dr-write">
        <span>Provider representative and signature</span>
        <span>Date</span>
      </div>
      <div className="dr-write">
        <span>Owner representative and signature</span>
        <span>Date</span>
      </div>
      <p className="dr-paper-limit">
        Keep the executed agreement and all test reports. Enter their references and terms under Infiltration. Mannahatta neither guarantees
        performance nor authenticates signatures.
      </p>
    </div>
  );
}
