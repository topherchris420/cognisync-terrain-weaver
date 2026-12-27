import {
  authorityRecord,
  blankCode,
  CODE_LABEL,
  SOURCES,
  type Authority,
  type CodeInput,
  type Determination,
  type Jurisdiction,
} from "@/lib/drainage/code";
import type { Project } from "@/lib/drainage/project";
import { CODE_LIMIT, num } from "./display";
import { Confirm, Field, Select } from "./Fields";

const JURISDICTIONS: [Jurisdiction, string][] = [
  ["unknown", "Select a rule"],
  ["dc", "Washington, DC"],
  ["nyc", "New York City"],
  ["local", "Other documented local rule"],
];
const SCOPE = {
  dc: "One contiguous DC project outside existing public right-of-way. Confirm common-plan limits and standard §520 retention without exemptions, waivers, relief or alternative compliance.",
  nyc: "NYC development discharging to City sewers. Check exclusions and Table 2.2 first. Some stormwater retrofits require only erosion and sediment control. Use one contributing area and one soil group.",
  local: "Use one minimum volume from the applicable local clause. Verify the units, jurisdiction, edition and exclusions with the reviewer.",
};

function DecisionForm({ a, change }: { a: Authority; change: (patch: Partial<Authority>) => void }) {
  return (
    <details className="dr-section">
      <summary>Record an authority decision</summary>
      <p>Optional. Copy the decision from a separate agency document. Recording it here changes no calculation.</p>
      <Select
        label="Reported outcome"
        value={a.outcome}
        change={(outcome) => change({ outcome })}
        options={[
          ["unrecorded", "No decision"],
          ["approved", "Approval"],
          ["conditional", "Conditional approval"],
          ["denied", "Denial"],
        ]}
      />
      {a.outcome !== "unrecorded" && (
        <>
          <Field label="Issuing authority" type="text" value={a.office} change={(office) => change({ office })} />
          <Field label="Decision reference" type="text" value={a.document} change={(document) => change({ document })} />
          <div className="dr-pairs">
            <Field label="Issue date" type="date" value={a.issued} change={(issued) => change({ issued })} />
            <Field label="Expiry, if stated" type="date" value={a.through} change={(through) => change({ through })} />
          </div>
          <Field label="Scope and conditions" type="textarea" value={a.conditions} change={(conditions) => change({ conditions })} />
          <Confirm
            label="I checked the original decision applies to this project and design."
            checked={a.matches}
            change={(matches) => change({ matches })}
          />
        </>
      )}
    </details>
  );
}

export function CodeControls({ project, input: i, update }: { project: Project; input: CodeInput; update: (v: CodeInput) => void }) {
  const change = (patch: Partial<CodeInput>) => update({ ...i, authority: { ...i.authority, matches: false }, ...patch });
  const quantity = (
    key:
      "disturbance" | "impervious" | "newImpervious" | "compacted" | "bmp" | "contributing" | "managed" | "reduced" | "onSite" | "offSite" | "target",
    label: string,
    unit = "ft²",
    hint?: string
  ) => <Field label={label} unit={unit} value={i[key]} change={(v) => change({ [key]: v })} hint={hint} />;
  const j = i.jurisdiction;
  return (
    <>
      <h2>Code applicability</h2>
      <Select
        label="Jurisdiction and rule"
        value={j}
        change={(next) => update(blankCode(next))}
        options={JURISDICTIONS.filter(
          ([id]) => project.jurisdiction === "unknown" || id === "unknown" || id === "local" || id === project.jurisdiction
        )}
      />
      <p>Changing rules clears this form. Use project records, including the common plan. The mapped parking lot may cover a different area.</p>
      {j !== "unknown" && (
        <>
          <p>{SCOPE[j]}</p>
          {j !== "local" && quantity("disturbance", "Total soil disturbance")}
          {j === "dc" && (
            <>
              <Select
                label="Any pre-project natural cover?"
                value={i.preNatural}
                change={(v) => change({ preNatural: v })}
                options={[
                  ["unknown", "Unknown"],
                  ["yes", "Yes"],
                  ["no", "No"],
                ]}
              />
              <h3>Post-project cover</h3>
              <p>Count each surface once. Natural cover has a zero coefficient. Enter 0 for absent cover.</p>
              {quantity("impervious", "Impervious cover")}
              {quantity("compacted", "Compacted cover")}
              {quantity("bmp", "Stormwater practice cover")}
              <h3>Documented retention</h3>
              {quantity("onSite", "On-site retention", "gal")}
              {quantity("offSite", "Eligible off-site retention", "gal")}
              <h3>Discharge limits</h3>
              <Confirm
                label="Include standard DC peak discharge checks under §520.2."
                checked={i.peaks}
                change={(peaks) => change({ peaks, scope: false })}
              />
              {i.peaks && (
                <>
                  <p>
                    Enter 24-hour design storm peaks from the project hydrology report. This pathway assumes the standard 2-year limit applies without
                    exceptions.
                  </p>
                  <div className="dr-pairs">
                    <Field label="2-year pre-development" unit="ft³/s" value={i.twoBefore} change={(twoBefore) => change({ twoBefore })} />
                    <Field label="2-year proposed" unit="ft³/s" value={i.twoAfter} change={(twoAfter) => change({ twoAfter })} />
                    <Field label="15-year pre-project" unit="ft³/s" value={i.fifteenBefore} change={(fifteenBefore) => change({ fifteenBefore })} />
                    <Field label="15-year proposed" unit="ft³/s" value={i.fifteenAfter} change={(fifteenAfter) => change({ fifteenAfter })} />
                  </div>
                  <Select
                    label="100-year peak limit applies?"
                    value={i.hundredApplies}
                    change={(hundredApplies) => change({ hundredApplies })}
                    options={[
                      ["unknown", "Unknown"],
                      ["yes", "Yes"],
                      ["no", "No"],
                    ]}
                  />
                  <p>
                    Required if the special flood hazard area expands, or if discharge bypasses the sewer system and the proposed 100-year peak will
                    flood a building.
                  </p>
                  {i.hundredApplies === "yes" && (
                    <div className="dr-pairs">
                      <Field
                        label="100-year pre-project"
                        unit="ft³/s"
                        value={i.hundredBefore}
                        change={(hundredBefore) => change({ hundredBefore })}
                      />
                      <Field label="100-year proposed" unit="ft³/s" value={i.hundredAfter} change={(hundredAfter) => change({ hundredAfter })} />
                    </div>
                  )}
                </>
              )}
            </>
          )}
          {j === "nyc" && (
            <>
              {quantity(
                "newImpervious",
                "New impervious area",
                "ft²",
                "Use the increase from the lowest cover in the prior five years. Enter 0 for no increase."
              )}
              {quantity("contributing", "Total contributing area", "ft²", "Include off-site tributary areas.")}
              {quantity("impervious", "Impervious cover within that area")}
              <Select
                label="Geotechnical soil group"
                value={i.group}
                change={(group) => change({ group })}
                options={[
                  ["unknown", "Unknown"],
                  ["A", "A"],
                  ["B", "B"],
                  ["C", "C"],
                  ["D", "D"],
                ]}
              />
              <h3>Documented practice credits</h3>
              {quantity("managed", "Water quality volume managed", "ft³")}
              {quantity("reduced", "Runoff reduction volume", "ft³")}
            </>
          )}
          {j === "local" && (
            <>
              <Field type="text" label="Jurisdiction, rule, edition and clause" value={i.rule} change={(rule) => change({ rule })} />
              {quantity("target", "Required minimum", "ft³")}
              {quantity("managed", "Eligible volume", "ft³")}
            </>
          )}
          <Field type="text" label="Credit calculation or plan reference" value={i.reference} change={(reference) => change({ reference })} />
          <Confirm checked={i.scope} label="I checked this rule, its scope and exclusions for this design." change={(scope) => change({ scope })} />
          <DecisionForm a={i.authority} change={(patch) => change({ authority: { ...i.authority, matches: false, ...patch } })} />
        </>
      )}
    </>
  );
}

export function CodeResults({ input: i, result, today }: { input: CodeInput; result: Determination; today: string }) {
  const j = i.jurisdiction;
  return (
    <>
      <div className="dr-panel">
        <h2>Code compliance · {i.peaks && j === "dc" ? "volume and peaks" : "volume"}</h2>
        <div role="status">
          <h3 className="dr-decision" data-warn={result.status === "short"}>
            {CODE_LABEL[result.status]}
          </h3>
          <p>{result.reason}</p>
        </div>
        {result.checks.length > 0 && (
          <table className="dr-table">
            <caption>Determination against project records</caption>
            <thead>
              <tr>
                <th scope="col">Requirement</th>
                <th scope="col">Limit</th>
                <th scope="col">Reported</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {result.checks.map((c) => (
                <tr key={c.criterion}>
                  <th scope="row">
                    {c.criterion} ({c.unit})
                  </th>
                  <td>{c.required === null ? "—" : (c.unit === "ft³/s" ? "≤ " : "≥ ") + num(c.required, 3)}</td>
                  <td>{c.credited === null ? "—" : num(c.credited, 3)}</td>
                  <td>
                    {c.status === "unknown"
                      ? "Pending"
                      : c.status === "short"
                        ? num(Math.abs(c.required! - c.credited!), 3) + (c.unit === "ft³/s" ? " over" : " short")
                        : "Meets"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p>{CODE_LIMIT} Temporary storage, pipe flow and modeled infiltration confer no automatic credit.</p>
        {j === "local" && (
          <p>
            {i.rule || "No local clause recorded."} The comparison uses the entered minimum. The app has no independent rule source for this clause.
          </p>
        )}
        {(j === "dc" || j === "nyc") && (
          <p>
            <a href={SOURCES[j].url} target="_blank" rel="noopener noreferrer">
              {SOURCES[j].title} (PDF)
            </a>
          </p>
        )}
      </div>
      <div className="dr-authority">
        <h3>Authority determination</h3>
        <p>{authorityRecord(i.authority, today)}</p>
        {i.authority.outcome !== "unrecorded" && i.authority.conditions && <p>Reported conditions · {i.authority.conditions}</p>}
      </div>
      {j === "dc" && (
        <div className={i.peaks ? "dr-peak-methods" : undefined}>
          <h3>DC major land disturbance</h3>
          <p>
            At least 5,000 ft² disturbed, with any prior natural cover or at least 2,500 ft² of post-project impervious cover. Repaving that leaves
            underlying soil unexposed is excluded from disturbance.
          </p>
          <p>
            For the 1.2 in, 24-hour event after 72 dry hours, multiply 0.25 × compacted area plus 0.95 × (impervious + practice area) by 1.2 × 7.48 ÷
            12. At least half the total gallons must be retained on site under this pathway.
          </p>
          <p>
            {i.peaks
              ? "The 2-year peak is compared with pre-development conditions. The 15-year and applicable 100-year peaks use pre-project conditions."
              : "Peak discharge (§520.2) is unchecked."}{" "}
            Verify floodplain, waterfront and off-site credit restrictions separately. For transfers between drainage areas, check §520.5, including
            parking area routing and treatment.
          </p>
        </div>
      )}
      {j === "nyc" && (
        <>
          <h3>NYC construction permit area triggers</h3>
          <p>
            At least 20,000 ft² of disturbance or 5,000 ft² of new impervious cover. Confirm the project requires water quality and runoff reduction
            controls.
          </p>
          <p>
            Water quality volume uses 1.5 ÷ 12 × contributing ft² × (0.05 + 0.009 × impervious percent). Minimum reduction uses 1.5 ÷ 12 × 0.95 × new
            impervious ft² × soil factor (A 0.55, B 0.40, C 0.30, D 0.20).
          </p>
          <p>
            Check the practice hierarchy, site and practice sizing, erosion, sewer operations, no-net-increase rules and any state criteria
            separately.
          </p>
        </>
      )}
      <p className="dr-fine">
        Comparisons use unrounded values. Confirm current rules, project classification, permits and documented credit eligibility with the local
        authority.
      </p>
    </>
  );
}
