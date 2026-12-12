import { FLUSHING_PARKING_RECORD as site, parkingFieldComparison } from "@/lib/agri/parkingFieldBrief";
import "@/styles/parking-field-brief.css";

const volume = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export function ParkingFieldBrief({ areaM2, storm, mappedCapacity }: {
  areaM2: number;
  storm: { label: string; mm: number; detail: string };
  mappedCapacity: number;
}) {
  const { baseline, options, rangesOverlap } = parkingFieldComparison(areaM2, storm.mm);
  const mapped = Number.isInteger(mappedCapacity) && mappedCapacity > 0;
  return (
    <article className="parking-field-brief" id="field-brief" aria-labelledby="field-brief-title" tabIndex={-1}>
      <header>
        <p className="field-brief-kicker">Mannahatta · Before the first site visit</p>
        <h2 id="field-brief-title">Flushing #2 field brief</h2>
        <p>{site.address}</p>
      </header>
      <div className="field-brief-context">
        <p><strong>Layout feasibility unverified.</strong> Neither option confirms that stalls, accessible routes, or charging equipment can stay in place.</p>
        <p><a href={site.dotUrl}>NYC DOT</a> lists <strong>{site.total} spaces</strong>, including {site.accessible} accessible and {site.fastCharging} fast-charging spaces (checked {site.checked}). {mapped ? <><a href={site.osmUrl}>OpenStreetMap</a> supplies the outline and lists {mappedCapacity} spaces.{mappedCapacity !== site.total && " The counts disagree; verify the current layout on site."}</> : <>The <a href={site.osmUrl}>OpenStreetMap</a> outline does not provide a usable capacity for comparison.</>}</p>
      </div>
      <section aria-labelledby="field-brief-comparison">
        <h3 id="field-brief-comparison">Two options under the same storm</h3>
        <p><strong>{storm.label}, {volume.format(storm.mm)} mm.</strong> Rainfall basis: {storm.detail}. Untreated lot: {volume.format(baseline)} m³ of modeled runoff.</p>
        <table>
          <caption>Modeled runoff remaining, in cubic meters</caption>
          <thead><tr><th scope="col">Scenario</th><th scope="col">Central</th><th scope="col">Storage range</th></tr></thead>
          <tbody>{options.map((option) => (
            <tr key={option.id}><th scope="row">{option.label}<small>{option.scope}</small></th><td>{volume.format(option.central)}</td><td>{volume.format(option.lower)}–{volume.format(option.upper)}</td></tr>
          ))}</tbody>
        </table>
        <p>{rangesOverlap ? "Storage ranges overlap; this screen does not separate the options on runoff alone." : "The ranges separate under these assumptions only; that does not establish which option fits the site."} The ranges vary storage, not rainfall or soil uncertainty. The model starts with empty storage; outlet and infiltration are unverified.</p>
      </section>
      <section aria-labelledby="field-brief-checks">
        <h3 id="field-brief-checks">Check on foot</h3>
        <ul>
          <li><strong>Chargers:</strong> locate equipment and keep service access clear.</li>
          <li><strong>Accessible routes:</strong> trace stalls, access aisles, and paths to exits.</li>
          <li><strong>Drains:</strong> locate inlets and verify where they discharge.</li>
          <li><strong>Slope and soil:</strong> trace where water flows and flag feasible edges for infiltration testing.</li>
        </ul>
        <p className="field-brief-notes">Site notes: __________________________________________________</p>
      </section>
      <footer>
        <p>Use this to plan a site visit, not for drainage design or permits. <a href="https://phaseroot.vercel.app/demos/parking-lot">Open the demo and methods</a>.</p>
        <button className="field-brief-print" type="button" onClick={() => window.print()}>Print or save brief as PDF</button>
      </footer>
    </article>
  );
}
