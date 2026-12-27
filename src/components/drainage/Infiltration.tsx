import { LABEL } from "@/lib/drainage/design";
import { GUARANTEE_LABEL, type Agreement, type Assessment, type Evidence, type FieldTest } from "@/lib/drainage/infiltration";
import { Confirm, Field } from "./Fields";
import { CREDIT_LIMIT, num } from "./display";

function Tests({ field: f, change }: { field: FieldTest; change: (v: Partial<FieldTest>) => void }) {
  return (
    <>
      <Field
        type="text"
        max={300}
        label="Stabilized test rates"
        unit="in/h"
        value={f.readings}
        change={(readings) => change({ readings })}
        hint="Separate all readings with commas. Use native soil at the proposed bottom, excluding underdrain discharge."
      />
      <div className="dr-pairs">
        <Field type="date" label="Test date" value={f.date} change={(date) => change({ date })} />
        <Field type="date" label="Valid through" value={f.validThrough} change={(validThrough) => change({ validThrough })} />
      </div>
      <Field type="text" label="Tester, method and report" value={f.report} change={(report) => change({ report })} />
      <div className="dr-pairs">
        <Field label="Infiltrating base" unit="%" value={f.bottomPct} change={(bottomPct) => change({ bottomPct })} />
        <Field label="Safety factor" value={f.factor} change={(factor) => change({ factor })} />
      </div>
      <Confirm
        label="A qualified reviewer cleared the test coverage, base area, groundwater, bedrock, contamination and liner constraints for this layout."
        checked={f.reviewed}
        change={(reviewed) => change({ reviewed })}
      />
      <Confirm label="These tests cover the installed work." checked={f.asBuilt} change={(asBuilt) => change({ asBuilt })} />
    </>
  );
}

function Terms({ a, change }: { a: Agreement; change: (v: Partial<Agreement>) => void }) {
  return (
    <>
      <p>Transcribe an executed provider agreement covering every installed treatment. Check the original document before relying on its terms.</p>
      <Field type="text" max={120} label="Provider" value={a.provider} change={(provider) => change({ provider })} />
      <Field type="text" label="Signed document reference" value={a.document} change={(document) => change({ document })} />
      <Field label="Promised minimum at every base" unit="in/h" value={a.minimum} change={(minimum) => change({ minimum })} />
      <div className="dr-pairs">
        <Field type="date" label="Start date" value={a.start} change={(start) => change({ start })} />
        <Field type="date" label="End date" value={a.end} change={(end) => change({ end })} />
      </div>
      <Field
        type="textarea"
        label="Coverage, maintenance and retest conditions"
        value={a.conditions}
        change={(conditions) => change({ conditions })}
      />
      <Field type="textarea" label="Remedy if a test fails" value={a.remedy} change={(remedy) => change({ remedy })} />
      <Confirm
        label="I checked this signed document covers this site, layout and native-soil test method."
        checked={a.signed}
        change={(signed) => change({ signed })}
      />
    </>
  );
}

export function InfiltrationControls({ e, assessment, update }: { e: Evidence; assessment: Assessment; update: (v: Evidence) => void }) {
  const active = assessment.cells.filter((c) => c.active);
  return (
    <>
      <h2>Field evidence</h2>
      <p>Each base needs its own soil tests. The calculation gives zero native infiltration credit until the records are complete and current.</p>
      {!active.length && <p>Select a treatment on the Drainage design tab first.</p>}
      {active.map((c) => (
        <details className="dr-section" key={c.id}>
          <summary>{LABEL[c.id]} tests</summary>
          <Tests
            field={e[c.id]}
            change={(patch) => {
              const verification = "reviewed" in patch || "asBuilt" in patch ? {} : { reviewed: false, asBuilt: false };
              update({ ...e, [c.id]: { ...e[c.id], ...verification, ...patch } });
            }}
          />
          {c.problems.length > 0 && (
            <ul className="dr-list">
              {c.problems.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          )}
        </details>
      ))}
      <details className="dr-section">
        <summary>Provider guarantee</summary>
        <Terms a={e.agreement} change={(patch) => update({ ...e, agreement: { ...e.agreement, signed: false, ...patch } })} />
      </details>
      <p>
        Use the dates from the field report. Editing a test or agreement clears its confirmations. The study file and printout include these details.
      </p>
    </>
  );
}

export function InfiltrationResults({ assessment }: { assessment: Assessment }) {
  const { guarantee, cells } = assessment;
  return (
    <>
      <div className="dr-panel">
        <h2>Infiltration guarantee</h2>
        <div role="status">
          <h3 className="dr-decision" data-warn={["below", "expired"].includes(guarantee.status)}>
            {GUARANTEE_LABEL[guarantee.status]}
          </h3>
          <p>{guarantee.reason}</p>
        </div>
        <p className="dr-fine">{CREDIT_LIMIT}</p>
      </div>
      <table className="dr-table">
        <caption>Test evidence and full-storage drawdown</caption>
        <thead>
          <tr>
            <th scope="col">Native soil</th>
            {cells.map((c) => (
              <th key={c.id} scope="col">
                {LABEL[c.id]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[
            ["Slowest field test", ...cells.map((c) => (!c.active ? "—" : c.minimum === null ? "Unknown" : num(c.minimum, 3) + " in/h"))],
            ["Design rate at base", ...cells.map((c) => (!c.active ? "—" : num(c.rate, 3) + " in/h"))],
            ["Across footprint", ...cells.map((c) => (!c.active ? "—" : num(c.effective, 3) + " in/h"))],
            ["Native soil alone", ...cells.map((c) => (!c.active ? "—" : c.drawdownHours === null ? "No drawdown" : num(c.drawdownHours, 1) + " h"))],
            ["Planning goal", ...cells.map((c) => (!c.active ? "—" : c.goalHours + " h"))],
            ["Test floor for goal", ...cells.map((c) => (!c.active ? "—" : c.target === null ? "Review inputs" : c.target + " in/h"))],
          ].map(([label, garden, paving]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{garden}</td>
              <td>{paving}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Use the test floor to specify a measurable acceptance target with a provider. It is the full storage depth divided by the planning hours and
        infiltrating fraction, multiplied by the safety factor and rounded up.
      </p>
      <p>
        The model divides the lowest stabilized reading by the safety factor, caps that result at 5 in/h and applies it only to the infiltrating base.
        A provider’s promise changes no flow.
      </p>
      <p className="dr-fine">
        These are planning assumptions. Underdrains can empty storage without infiltrating any water. Retest after installation, clogging, repairs or
        changes to the footprint.
      </p>
    </>
  );
}
