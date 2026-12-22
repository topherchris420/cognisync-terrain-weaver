import { LotPlan } from "@/components/demos/LotPlan";
import { formatUsd } from "@/lib/agri/format";
import {
  briefQuery,
  costBasis,
  describeTradeoff,
  formatArea,
  formatCubicMetres,
  formatSquareMetres,
  formatStormDepth,
  formatVolume,
  keptOut,
  percent,
  spacesByArea,
  storageDepthInches,
  unitCostPerSqFt,
  type FieldBrief,
  type Statement,
} from "@/lib/agri/parkingFieldBrief";
import { compass } from "@/lib/agri/groundRecords";
import { SITE } from "@/lib/site";
import "@/styles/parking-field-brief.css";

const day = (d: Date) => d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
const BUILD = ((import.meta.env?.VITE_GIT_COMMIT as string | undefined) || "unrecorded").slice(0, 7);

function Sentence({ parts }: { parts: Statement }) {
  return (
    <>
      {parts.map((part, i) => {
        if (typeof part === "string") return part;
        if (part.href) return <a key={i} href={part.href}>{part.text}</a>;
        return part.strong ? <strong key={i}>{part.text}</strong> : part.text;
      })}
    </>
  );
}

/**
 * The one-page brief. The sheet on screen is the sheet that prints: there is
 * no second rendering to fall out of step with it.
 */
export function ParkingFieldBrief({ brief, preparedOn = new Date() }: { brief: FieldBrief; preparedOn?: Date }) {
  const { site, storm, options } = brief;
  const ft3 = (v: number) => formatVolume(brief, v);
  const kept = options.map((o) => keptOut(brief, o));
  const reopen = `${SITE.appUrl}${site.path}?${briefQuery(site, brief.scenario)}`;
  const spaces = spacesByArea(brief, options[0].allocation.footprintShare);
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
            <strong>{site.location}</strong>
          </dd>
          <dd>
            {formatArea(site.areaM2)} ({formatSquareMetres(site.areaM2)}) {site.outlineBasis}.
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
            <td className="field-sheet-note">Schematic, not surveyed. Areas are to scale on the outline; placement is illustrative{site.grade?.bearing != null && ", with the garden on the low side. The arrow is the average fall"}.</td>
            <th scope="col">
              <LotPlan ring={site.ring} grade={site.grade} label={`Plan of the lot today, all asphalt.${site.grade?.bearing != null ? ` The ground falls to the ${compass(site.grade.bearing)}.` : ""}`} />
              Today
            </th>
            {options.map((o) => (
              <th key={o.id} scope="col">
                <LotPlan
                  ring={site.ring}
                  practice={o.allocation.practice === "bioretention" ? "bioretention" : "permeable"}
                  share={o.allocation.footprintShare}
                  grade={site.grade}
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
                <b>{percent(o.allocation.footprintShare)}</b> <small>of the lot, {formatArea(o.footprintM2)}</small>
              </td>
            ))}
          </tr>
        </tbody>
        <tbody>
          <tr className="field-sheet-group">
            <th scope="rowgroup" colSpan={4}>
              Model estimates <small>each figure rounded on its own</small>
            </th>
          </tr>
          <tr>
            <th scope="row">Runoff leaving the lot</th>
            {[brief.baseline, ...options.map((o) => o.central)].map((v, i) => (
              <td key={i}>
                <b>{ft3(v)} ft³</b> <small>{formatCubicMetres(brief, v)} m³</small>
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">Runoff kept out</th>
            <td>Baseline</td>
            {options.map((o, i) => (
              <td key={o.id}>
                <b>{ft3(kept[i].central)} ft³</b> <small>{percent(kept[i].share)} of today’s</small>
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">Kept out, storage range</th>
            <td>–</td>
            {options.map((o, i) => (
              <td key={o.id}>{kept[i].span ? `${kept[i].span} ft³` : "No change*"}</td>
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
            <th scope="row">Storage depth</th>
            <td>–</td>
            {options.map((o) => (
              <td key={o.id}>{storageDepthInches(o)}</td>
            ))}
          </tr>
          <tr>
            <th scope="row">Construction cost</th>
            <td>–</td>
            {options.map((o) => (
              <td key={o.id}>
                <b>{formatUsd(o.cost.central)}</b>{" "}
                <small>{o.costBasis === "own" ? "at that unit cost" : `${formatUsd(o.cost.low)}–${formatUsd(o.cost.high)}`}</small>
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
              <td key={o.id}>{o.id === "permeable" ? "Assumed none; unverified" : spaces ? `About ${spaces} by area` : `${formatArea(o.footprintM2)}; no count supplied`}</td>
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
          <p key={c} className="field-sheet-caution">
            <strong>Caution.</strong> {c}{" "}
          </p>
        ))}
      </section>

      <div className="field-sheet-columns">
        <section aria-labelledby="field-sheet-observed">
          <h3 id="field-sheet-observed">Observed or published</h3>
          <ul>
            {site.records.map((parts, i) => (
              <li key={i}>
                <Sentence parts={parts} />
              </li>
            ))}
            {storm.basis === "gauge" && site.rain && (
              <li>
                <Sentence parts={site.rain.statement} />
              </li>
            )}
            <li>{costBasis(options)}</li>
          </ul>
        </section>
        <section aria-labelledby="field-sheet-unknown">
          <h3 id="field-sheet-unknown">Assumed or unknown</h3>
          <ul>
            <li>The whole outline is treated as asphalt (TR-55 CN 98). Runoff and cost scale with its area.</li>
            <li>Storage starts empty and runoff reaches it freely.</li>
            <li>Soil and slope are untested and change no number.</li>
            <li>Unknown: tested infiltration, surveyed grades, inlets and where they discharge, utilities, and the current stall layout.</li>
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
        <div className="field-sheet-lines">
          <div>
            <p>Notes</p>
            <div aria-hidden="true">
              {Array.from({ length: 16 }, (_, i) => (
                <i key={i} />
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer>
        <p>
          Prepared {day(preparedOn)}. Reopen this scenario: <a href={reopen}>{reopen.replace("https://", "")}</a>
        </p>
        <p>
          Site data {brief.retrievedOn}, {site.contentHash}. Build {BUILD}. {site.credit}
        </p>
      </footer>
    </article>
  );
}
