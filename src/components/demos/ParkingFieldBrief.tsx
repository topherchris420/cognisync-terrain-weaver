import { LotPlan } from "@/components/demos/LotPlan";
import { formatUsd } from "@/lib/agri/format";
import { SQ_FT_PER_M2 } from "@/lib/agri/gi";
import {
  describeTradeoff,
  FLUSHING_PARKING_RECORD as record,
  formatCubicFeet,
  formatStormDepth,
  formatVolume,
  keptOut,
  percent,
  scenarioQuery,
  spacesByArea,
  unitCostPerSqFt,
  type FieldBrief,
} from "@/lib/agri/parkingFieldBrief";
import { SITE } from "@/lib/site";
import "@/styles/parking-field-brief.css";

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const day = (d: Date) => d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
const BUILD = ((import.meta.env?.VITE_GIT_COMMIT as string | undefined) || "unrecorded").slice(0, 7);

/**
 * The one-page brief. The sheet on screen is the sheet that prints: there is
 * no second rendering to fall out of step with it.
 */
export function ParkingFieldBrief({ brief, preparedOn = new Date() }: { brief: FieldBrief; preparedOn?: Date }) {
  const { site, storm, options, mappedSpaces } = brief;
  const m3 = (v: number) => formatVolume(brief, v);
  const kept = options.map((o) => keptOut(brief, o));
  const retrieved = day(new Date(`${brief.retrievedOn}T12:00:00`));
  const reopen = `${SITE.appUrl}/demos/parking-lot/brief?${scenarioQuery(brief.scenario)}`;
  const spanCollapsed = kept.some((k) => k.span === null);
  return (
    <article className="field-sheet" aria-labelledby="field-sheet-title">
      <div className="field-sheet-head">
        <div>
          <p>Mannahatta field brief</p>
          <h2 id="field-sheet-title">{site.name}</h2>
        </div>
        <dl>
          <dt>Site</dt>
          <dd>
            <strong>{record.address}</strong>
          </dd>
          <dd>
            {whole.format(site.areaM2)} m² ({whole.format(site.areaM2 * SQ_FT_PER_M2)} ft²) inside the OpenStreetMap outline.
          </dd>
        </dl>
        <dl>
          <dt>Storm, same for every column</dt>
          <dd>
            <strong>
              {storm.label}, {formatStormDepth(storm.mm)}
            </strong>
          </dd>
          <dd>
            Basis: {storm.detail}. {storm.basis === "plan" && "Not a measurement here. "}Intensity is not modeled.
          </dd>
        </dl>
      </div>

      <p className="field-sheet-boundary">
        <strong>Pre-feasibility screening only.</strong> Not a drainage design, flood prediction, code-compliance determination, or infiltration guarantee.
      </p>

      <table>
        <caption className="sr-only">The lot today and two retrofit options under the same storm</caption>
        <thead>
          <tr>
            <td className="field-sheet-note">Schematic, not surveyed. Areas are to scale on the mapped outline; placement is illustrative.</td>
            <th scope="col">
              <LotPlan ring={site.ring} label="Plan of the lot today, all asphalt." />
              Today
            </th>
            {options.map((o) => (
              <th key={o.id} scope="col">
                <LotPlan
                  ring={site.ring}
                  practice={o.allocation.practice === "bioretention" ? "bioretention" : "permeable"}
                  share={o.allocation.footprintShare}
                  label={`Schematic plan: ${percent(o.allocation.footprintShare)} of the lot changed.`}
                />
                {o.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Hypothetical change</th>
            <td>None</td>
            {options.map((o) => (
              <td key={o.id}>
                <b>{percent(o.allocation.footprintShare)}</b> <small>of the lot, {whole.format(o.footprintM2)} m²</small>
              </td>
            ))}
          </tr>
        </tbody>
        <tbody>
          <tr className="field-sheet-group">
            <th scope="rowgroup" colSpan={4}>
              Model estimates
            </th>
          </tr>
          <tr>
            <th scope="row">Runoff leaving the lot</th>
            {[brief.baseline, ...options.map((o) => o.central)].map((v, i) => (
              <td key={i}>
                <b>{m3(v)} m³</b> <small>{formatCubicFeet(v)} ft³</small>
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">Runoff kept out</th>
            <td>Baseline</td>
            {options.map((o, i) => (
              <td key={o.id}>
                <b>{m3(kept[i].central)} m³</b> <small>{percent(kept[i].share)} of today’s</small>
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">Kept out, storage range</th>
            <td>–</td>
            {options.map((o, i) => (
              <td key={o.id}>{kept[i].span ? `${kept[i].span} m³` : "No change*"}</td>
            ))}
          </tr>
        </tbody>
        <tbody>
          <tr className="field-sheet-group">
            <th scope="rowgroup" colSpan={4}>
              Assumptions
            </th>
          </tr>
          <tr>
            <th scope="row">Lot area treated</th>
            <td>–</td>
            {options.map((o) => (
              <td key={o.id}>
                {percent(o.treatedShare)} <small>{o.allocation.loadingRatio}:1 loading</small>
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">Construction cost</th>
            <td>–</td>
            {options.map((o) => (
              <td key={o.id}>
                <b>{formatUsd(o.cost.central)}</b>{" "}
                <small>
                  {formatUsd(o.cost.low)}–{formatUsd(o.cost.high)}
                </small>
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">Unit cost</th>
            <td>–</td>
            {options.map((o) => (
              <td key={o.id}>{unitCostPerSqFt(o)}</td>
            ))}
          </tr>
          <tr>
            <th scope="row">Parking area given up</th>
            <td>None</td>
            {options.map((o) => (
              <td key={o.id}>{o.id === "edges" ? `About ${spacesByArea(brief, o.allocation.footprintShare)} spaces by area` : "Assumed none; unverified"}</td>
            ))}
          </tr>
        </tbody>
      </table>
      {spanCollapsed && (
        <p className="field-sheet-note">
          *Storage has room for all the runoff the model sends to it, so the drained area sets the result. That is not a sign of certainty.
        </p>
      )}

      <section aria-labelledby="field-sheet-tradeoff" className="field-sheet-tradeoff">
        <h3 id="field-sheet-tradeoff">The tradeoff</h3>
        <p>{describeTradeoff(brief).join(" ")}</p>
        {brief.cautions.map((c) => (
          <p key={c}>
            <strong>Caution.</strong> {c}
          </p>
        ))}
      </section>

      <div className="field-sheet-columns">
        <section aria-labelledby="field-sheet-observed">
          <h3 id="field-sheet-observed">Observed or published</h3>
          <ul>
            <li>
              <strong>{mappedSpaces === null ? "One parking count." : mappedSpaces === record.total ? "Parking counts match." : "Parking counts disagree."}</strong> <a href={record.dotUrl}>NYC DOT</a> lists {record.total} spaces, with {record.accessible} accessible and {record.fastCharging} fast-charging (checked {record.checked}).{" "}
              {mappedSpaces === null ? (
                <>
                  <a href={record.osmUrl}>OpenStreetMap</a> has no usable count to compare; its outline was retrieved {retrieved}.
                </>
              ) : (
                <>
                  <a href={record.osmUrl}>OpenStreetMap</a>, which supplies the outline, lists {mappedSpaces} (retrieved {retrieved}).
                </>
              )}
            </li>
            {storm.basis === "gauge" && (
              <li>
                Rain: <a href="https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries&stations=USW00094728&startDate=2015-01-01&endDate=2024-12-31&dataTypes=PRCP&format=json&units=metric">NOAA gauge USW00094728</a>, Central Park, about 11 km away, retrieved {retrieved}.
              </li>
            )}
            <li>Unit costs: published U.S. ranges, not local bids.</li>
          </ul>
        </section>
        <section aria-labelledby="field-sheet-unknown">
          <h3 id="field-sheet-unknown">Assumed or unknown</h3>
          <ul>
            <li>The whole outline is treated as asphalt (TR-55 CN 98).</li>
            <li>Storage starts empty and runoff reaches it freely.</li>
            <li>Unknown: soil and infiltration, grades, inlets and where they discharge, utilities, and the current stall layout.</li>
            <li>Ranges cover storage and unit cost only, not rain or soil.</li>
          </ul>
        </section>
      </div>

      <section aria-labelledby="field-sheet-checks" className="field-sheet-checks">
        <h3 id="field-sheet-checks">Check on site</h3>
        <ul>
          <li>
            <strong>Stalls:</strong> count total, accessible and charging spaces.
          </li>
          <li>
            <strong>Drains:</strong> locate inlets and verify where they discharge.
          </li>
          <li>
            <strong>Accessible routes:</strong> trace stalls, aisles and paths to exits.
          </li>
          <li>
            <strong>Slope:</strong> trace where water flows, and any low spots.
          </li>
          <li>
            <strong>Chargers:</strong> locate equipment and service access.
          </li>
          <li>
            <strong>Soil:</strong> flag feasible places for infiltration tests.
          </li>
        </ul>
        <p className="field-sheet-lines">Notes</p>
      </section>

      <footer>
        <p>
          Prepared {day(preparedOn)}. Reopen this scenario: <a href={reopen}>{reopen.replace("https://", "")}</a>
        </p>
        <p>
          Site data {brief.retrievedOn}, {brief.contentHash}. Build {BUILD}. Outline © OpenStreetMap contributors.
        </p>
      </footer>
    </article>
  );
}
