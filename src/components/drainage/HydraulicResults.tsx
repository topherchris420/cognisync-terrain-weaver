import { ArrowRight, Download } from "lucide-react";
import { LABEL, PRACTICE, type Design, type Inputs } from "@/lib/drainage/design";
import { sizeTreatments, sizeUnderdrains } from "@/lib/drainage/sizing";
import type { Weather } from "@/lib/drainage/forecast";
import type { Run, Comparison } from "@/lib/drainage/route";
import type { StudyRuns } from "@/lib/drainage/storm";
import { download, seriesCsv } from "@/lib/drainage/record";
import { area, duration, headline, LIMIT, moment, num, outlook, peak, rate, smallStorm, volume } from "./display";
import { FloodChart } from "./FloodChart";
import { Metric } from "./Fields";
import { ReadingComparison } from "./StormFile";

export function ScenarioTable({ data }: { data: Comparison }) {
  const { proposal, asphalt, stress } = data;
  return (
    <table className="dr-table">
      <caption>Same low point under different conditions</caption>
      <thead>
        <tr>
          <th scope="col">Scenario</th>
          <th scope="col">Peak depth</th>
          <th scope="col">At or above concern</th>
          <th scope="col">Spill</th>
        </tr>
      </thead>
      <tbody>
        {[{ name: "Asphalt", run: asphalt }, { name: "Proposed", run: proposal }, ...stress].map(({ name, run }) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>{peak(run)}</td>
            <td>
              {duration(run.aboveMin)}
              {run.stillAbove ? "+" : ""}
            </td>
            <td>{volume(run.spill)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function FloodResults({ data, d, weather, design }: { data: StudyRuns; d: Design; weather: Weather | null; design: () => void }) {
  const r = data.proposal;
  return (
    <>
      <div className="dr-panel dr-flood">
        <div className="dr-horizontal">
          <h2>Flood prediction</h2>
          <span className="dr-kicker">
            {num(r.rainIn, 3)} in / {duration(r.durationMin)}
          </span>
        </div>
        <p className="dr-status" role="status" data-warn={r.firstAlertMin !== null}>
          {headline(r)}
          <span className="sr-only"> · {peak(r)} peak</span>
        </p>
        <dl className="dr-metrics">
          <Metric
            label="Peak water depth"
            value={peak(r)}
            note={r.firstPondMin !== null ? "At " + moment(r.peakMin, weather) : "No standing water"}
          />
          <Metric label="Depth of concern" value={moment(r.firstAlertMin, weather)} note={`${num(d.alertIn, 2)} in above low point`} />
          <Metric label="Surface spill" value={volume(r.spill)} note={`Beyond ${num(d.crestIn, 2)} in`} />
        </dl>
        <FloodChart comparison={data} design={d} weather={weather} />
        <ReadingComparison readings={data.readings} />
        <p>{outlook(r, d, weather)}</p>
        <p className="dr-fine">
          {LIMIT}{" "}
          <a target="_blank" rel="noopener noreferrer" href="https://www.weather.gov/">
            Check weather.gov
          </a>
        </p>
        {smallStorm(r) && <p className="dr-warning">TR-55 is less accurate below 0.5 in of runoff. Use caution with this small storm.</p>}
      </div>
      <div className="dr-action">
        <div>
          <h3>
            {r.extraDetentionFt3 > 1e-7 ? `${volume(Math.ceil(r.extraDetentionFt3))} more storage to limit depth` : "Check the outlet and drawdown"}
          </h3>
          <p>
            {r.extraDetentionFt3 > 1e-7
              ? "Extra detention needed at this outlet to keep depth at or below the concern line, before freeboard."
              : "A smaller storm can still cause flooding if storage is occupied or the outlet fails."}
          </p>
        </div>
        <button type="button" className="dr-btn" onClick={design}>
          Size drainage <ArrowRight aria-hidden size={17} />
        </button>
      </div>
      <ScenarioTable data={data} />
      <p className="dr-fine">
        Each stress test changes one assumption. Timing follows the storm and up to 72 hours of recovery. ≥ marks depth capped by spill. + means water
        still exceeds the threshold at the end.
      </p>
      <button
        type="button"
        className="dr-quiet"
        onClick={() => download(seriesCsv(r, data.readings), "drainage-minutes.csv", "text/csv;charset=utf-8")}
      >
        <Download aria-hidden size={16} /> Download minute-by-minute CSV
      </button>
    </>
  );
}

export function Balance({ run }: { run: Run }) {
  const rows = [
    ["Initial treatment and pool water", run.initial],
    ["Rain on treatments + asphalt runoff", run.inflow],
    ["Pipe discharge, including underdrains", run.out],
    ["Soil infiltration", run.infiltrated],
    ["Surface spill", run.spill],
    ["Remaining in treatments and pool", run.remaining],
  ] as const;
  return (
    <table className="dr-table dr-balance">
      <caption>Water balance through {duration(run.series.length - 1)}</caption>
      <thead>
        <tr>
          <th scope="col">Path</th>
          <th scope="col">In</th>
          <th scope="col">Out or held</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, v], i) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{i < 2 ? volume(v) : "—"}</td>
            <td>{i >= 2 ? volume(v) : "—"}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          <td>{volume(run.initial + run.inflow)}</td>
          <td>{volume(run.out + run.spill + run.remaining + run.infiltrated)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

export function TreatmentTable({ run }: { run: Run }) {
  return (
    <table className="dr-table">
      <caption>Separate treatment catchments</caption>
      <thead>
        <tr>
          <th scope="col">Water path</th>
          {run.cells.map((c) => (
            <th scope="col" key={c.id}>
              {LABEL[c.id]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {[
          ["Footprint", ...run.cells.map((c) => area(c.footprint))],
          ["Assigned asphalt", ...run.cells.map((c) => area(c.connected))],
          ["Storage available", ...run.cells.map((c) => volume(c.capacity - c.initial))],
          ["New inflow", ...run.cells.map((c) => volume(c.inflow))],
          ["Overflow to low point", ...run.cells.map((c) => volume(c.overflow))],
          ["At end of rain", ...run.cells.map((c) => volume(c.endOfRain))],
          ["To native soil", ...run.cells.map((c) => volume(c.infiltrated))],
          ["To underdrain", ...run.cells.map((c) => volume(c.released))],
          ["Empty after rain", ...run.cells.map((c) => (!c.footprint ? "—" : c.emptyAfterMin === null ? ">72 h" : duration(c.emptyAfterMin)))],
          ["After recovery", ...run.cells.map((c) => volume(c.stored))],
        ].map(([label, garden, paving]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{garden}</td>
            <td>{paving}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Sizing({ d, r }: { d: Design; r: Run }) {
  return (
    <>
      <dl className="dr-metrics">
        <Metric label="Peak demand" value={rate(r.peakDemandCfs)} note="Surface + underdrains" />
        <Metric label="Usable pipe flow" value={rate(r.systemCfs)} note={d.outfallCfs < r.pipeCfs ? "Limited by outfall" : "Limited by pipe"} />
        <Metric label="Peak depth" value={peak(r)} note={`${area(r.poolArea)} at spill`} />
      </dl>
      <table className="dr-table">
        <caption>Outlet capacity for peak inflow</caption>
        <thead>
          <tr>
            <th scope="col">Component</th>
            <th scope="col">Available</th>
            <th scope="col">Needed</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Inlet after blockage</th>
            <td>{rate(r.inletCfs)}</td>
            <td>{rate(r.peakSurfaceCfs)}</td>
          </tr>
          <tr>
            <th scope="row">Full pipe</th>
            <td>{rate(r.pipeCfs)}</td>
            <td>{rate(r.peakDemandCfs)}</td>
          </tr>
          <tr>
            <th scope="row">Downstream limit</th>
            <td>{rate(d.outfallCfs)}</td>
            <td>{rate(r.peakDemandCfs)}</td>
          </tr>
        </tbody>
      </table>
      <p>
        {r.pipeSizeIn === null
          ? "No candidate pipe through 120 in meets this peak at the entered grade."
          : r.pipeSizeIn
            ? `Smallest tested diameter for this demand is ${r.pipeSizeIn} in.`
            : "No pipe demand during this run."}{" "}
        {r.requiredInletCfs === null
          ? "A fully blocked inlet cannot pass surface flow."
          : `Allow at least ${rate(Math.ceil(r.requiredInletCfs * 100) / 100)} at the inlet before blockage.`}
      </p>
      <p>
        {r.extraDetentionFt3 <= 1e-7 ? (
          "Depth stays at or below the concern line for this storm."
        ) : (
          <>
            Add {volume(Math.ceil(r.extraDetentionFt3))} of detention to limit depth to {num(d.alertIn, 2)} in.{" "}
            {r.extraToContainFt3 > 1e-7 && <>Preventing spill alone needs {volume(Math.ceil(r.extraToContainFt3))}.</>}
          </>
        )}{" "}
        Allow separate freeboard.
      </p>
      {r.peakDemandCfs > d.outfallCfs + 1e-8 && (
        <p className="dr-warning">The receiving system limits discharge. A larger pipe alone cannot carry this demand.</p>
      )}
    </>
  );
}

export function TreatmentSizing({ d, r, areaFt2, edit }: { d: Design; r: Run; areaFt2: number; edit?: (patch: Partial<Inputs>) => void }) {
  const sizes = sizeTreatments(d, r.rainIn, areaFt2);
  if (!sizes.length) return null;
  return (
    <div className="dr-options">
      <h3>Size each treatment for this storm</h3>
      <p>Keep each catchment fixed. Allow for initial water and no release during rain. Bypass still needs an outlet.</p>
      {sizes.map((s) => (
        <section key={s.id}>
          <h4>
            {LABEL[s.id]} · {volume(s.needFt3)} extra water space
          </h4>
          <p>
            {s.proposedPct === null ? (
              "Even direct rain exceeds the free depth. A larger area alone cannot contain it."
            ) : !s.fits ? (
              "The required footprint would overlap the low point. Revise the layout."
            ) : s.areaPatch ? (
              <>
                Convert {area(s.extraFt2!)} of connected asphalt to reach {num(s.proposedPct, 3)}% of the lot.
              </>
            ) : (
              "The current footprint fits the assigned water and reference loading limit."
            )}{" "}
            {s.storageIn === null ? "No free storage remains." : <>At the current area, allow {num(s.storageIn, 2)} in of effective water depth.</>}
          </p>
          {edit && (s.areaPatch || s.targetDepth) && (
            <div>
              {s.areaPatch && (
                <button type="button" className="dr-btn" onClick={() => edit(s.areaPatch!)}>
                  Try {num(s.proposedPct!, 3)}% area
                </button>
              )}
              {s.targetDepth && (
                <button type="button" className="dr-btn" onClick={() => edit(s.targetDepth!)}>
                  Try {num(s.storageIn!, 2)} in storage
                </button>
              )}
            </div>
          )}
        </section>
      ))}
      <p className="dr-fine">
        Area options respect the brief’s loading limits. Check capacity, footprint, utilities, access and drawdown on site. Effective water depth is
        not excavation depth.
      </p>
    </div>
  );
}

export function Recovery({ run, edit }: { run: Run; edit?: (patch: Partial<Inputs>) => void }) {
  const trial = sizeUnderdrains(run);
  if (!trial) return null;
  const { cells, combined, fits, patch } = trial;
  const rates = cells.map((c) => LABEL[c.id] + " " + num(c.rate, 3) + " ft³/s for " + c.hours + " h").join(" · ");
  if (!edit)
    return (
      <p>
        Underdrain trial for full storage without infiltration · {rates}.{" "}
        {fits ? "Verify discharge permission and head." : "Exceeds shared capacity."}
      </p>
    );
  return (
    <div className="dr-action">
      <div>
        <h3>Check recovery after rain</h3>
        <p>{rates}.</p>
        <p>
          These constant flows empty full storage without soil credit or more rain. Together they need {num(combined, 3)} ft³/s of shared capacity.
          Underdrains leave less room for surface flow.
        </p>
        {!fits && <p className="dr-warning">The pipe or downstream limit cannot carry these rates together.</p>}
        <p className="dr-fine">
          Verify discharge permission, slope and available head. An outlet can empty storage without infiltrating water. Check the revised flood
          prediction after a trial.
        </p>
      </div>
      {patch && (
        <button type="button" className="dr-btn" onClick={() => edit(patch)}>
          Test underdrain rates
        </button>
      )}
    </div>
  );
}

export function DesignResults({ data, d, areaFt2, edit }: { data: Comparison; d: Design; areaFt2: number; edit: (patch: Partial<Inputs>) => void }) {
  const r = data.proposal;
  return (
    <>
      <div className="dr-panel">
        <h2>Outlet sizing</h2>
        <Sizing d={d} r={r} />
        {r.pipeSizeIn !== null && r.pipeSizeIn > d.diameterIn && (
          <button type="button" className="dr-btn" onClick={() => edit({ diameterIn: String(r.pipeSizeIn) })}>
            Test a {r.pipeSizeIn} in pipe
          </button>
        )}
        <p className="dr-fine">
          Uniform gravity flow in a full circular pipe. Check head, tailwater, inverts, entrance losses, local size rules and a safe overflow route
          with an engineer.
        </p>
      </div>
      <TreatmentSizing d={d} r={r} areaFt2={areaFt2} edit={edit} />
      <Recovery run={r} edit={edit} />
      <TreatmentTable run={r} />
      <p>
        {area(r.untreated)} of asphalt stays unassigned. {volume(r.bypass)} bypasses treatment. With overflow, {volume(r.pondInflow)} reaches the low
        point.
      </p>
      {r.cells.map(
        (c) =>
          c.connected > PRACTICE[c.id].maxLoadingRatio * c.footprint + 1e-7 && (
            <p className="dr-warning" key={c.id}>
              {LABEL[c.id]} exceeds the brief’s {PRACTICE[c.id].maxLoadingRatio}:1 loading guideline. Reduce connected area or increase the footprint.
            </p>
          )
      )}
      {r.cells.some((c) => c.stored > 1e-7) && (
        <p className="dr-warning">
          Storage remains occupied after 72 hours. Verify native soil or provide a designed underdrain before relying on recovery.
        </p>
      )}
      <Balance run={r} />
      <p className="dr-fine">
        All figures rounded independently. No native soil credit without reviewed tests. Infiltration and underdrain totals can include water already
        in storage.
      </p>
    </>
  );
}
