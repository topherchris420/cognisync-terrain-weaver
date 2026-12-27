import { useId, useState } from "react";
import blocks from "@/lib/city/dc-blocks.json";
import zone from "@/lib/city/half-street-hazard.json";
import { halfStreetLot } from "@/lib/city/halfStreet";

const [lon, lat] = blocks.origin;
const west = Math.min(...halfStreetLot.site.ring.map(([x]) => x));
const north = Math.max(...halfStreetLot.site.ring.map(([, y]) => y));
// Place the neighborhood relative to the northwest corner of the study's bounding box.
const dx = (lon - west) * 111320 * Math.cos(lat * Math.PI / 180);
const dy = (north - lat) * 111320;
const points = (ring: number[][]) => ring.map(p => p.join(",")).join(" ");

export function HalfStreetMap() {
  const [proposal, setProposal] = useState(false);
  const id = useId().replace(/:/g, "");
  return (
    <figure className="hs-map">
      <div className="hs-tabs hs-screen" role="group" aria-label="Map layer">
        <button type="button" aria-pressed={!proposal} onClick={() => setProposal(false)}>Flood zone</button>
        <button type="button" aria-pressed={proposal} onClick={() => setProposal(true)}>Proposed layout</button>
      </div>
      <svg viewBox="-48 -28 156 131" role="img" aria-label={proposal
        ? "Concept only. Permeable parking in the center with planted cells along the western edge."
        : "North-up plan. FEMA shaded Zone X intersects the west and northwest of the mapped outline."}>
        <defs>
          <pattern id={id + "hatch"} patternUnits="userSpaceOnUse" width="2" height="2" patternTransform="rotate(34)">
            <rect width="2" height="2" fill="#88512b" />
            <path d="M0 0V2" stroke="#ffd18e" strokeWidth=".95" />
          </pattern>
          <pattern id={id + "bays"} patternUnits="userSpaceOnUse" width="10" height="5">
            <path d="M0 4.9H10 M5 0V5" fill="none" stroke="#95aeb8" strokeOpacity=".45" strokeWidth=".18" />
          </pattern>
        </defs>
        <rect x="-48" y="-28" width="156" height="131" fill="#111a1e" />
        <g transform={`translate(${dx} ${dy})`}>
          {blocks.buildings.map((b, i) => <polygon key={i} points={points(b)} fill="#233035" stroke="#3a4a51" strokeWidth=".25" />)}
          {blocks.roads.map((r, i) => <polyline key={i} points={points(r)} fill="none" stroke="#36454a" strokeWidth="6" />)}
        </g>
        <g fontSize="3.5" fontFamily="Overpass Mono, monospace" letterSpacing=".3" textAnchor="middle" fill="#ecf3f5">
          <text x="31" y="-17.2">L ST SW</text><text x="31" y="93.7">M ST SW</text>
          <text transform="translate(-10.8 40) rotate(-90)">HALF ST SW</text>
          <text x="96" y="-17">N</text><path d="M96 -15l-2.5 9 2.5-1.9 2.5 1.9Z" />
        </g>
        <path d={zone.outline} fill="#36454b" />
        {proposal ? (
          <g>
            <path d={zone.outline} fill={`url(#${id}bays)`} />
            {[3, 44].map(y => (
              <g key={y} transform={`translate(0 ${y})`}>
                {[21, 28, 35].map(x => <rect key={x} x={x} width="6.4" height="36.2" fill="#c1a2eb" stroke="#eedcff" strokeWidth=".24" />)}
                <rect x="10" y="5" width="5.2" height="26.7" fill="#89b66a" stroke="#c7e9a7" strokeWidth=".25" />
                {[9, 18, 27].map(cy => <circle key={cy} cx="12.6" cy={cy} r="2" fill="#d2f3b2" />)}
                <path d="M54 18H44l2-2M44 18l2 2 M20 18h-3.5l1.5-1.5M16.5 18l1.5 1.5" stroke="#fff" strokeWidth=".5" fill="none" />
              </g>
            ))}
          </g>
        ) : <path d={zone.path} fill={`url(#${id}hatch)`} stroke="#ffc67a" strokeWidth=".3" />}
        <path d={zone.outline} fill="none" stroke="#ffc814" strokeWidth=".65" />
      </svg>
      <figcaption>
        {proposal ? <><strong>Concept only</strong> · Purple paving, green rain gardens. Arrows suggest inflow. Grades, trees and placements need checking.</>
          : <><strong>Hatched area</strong> · About {(zone.share * 100).toFixed(1)}% of the parking outline intersects FEMA shaded Zone X. The rest maps as minimal hazard Zone X.</>}
      </figcaption>
      <p className="hs-credit"><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a> · <a href="https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28">FEMA NFHL</a> · Dec 26, 2026</p>
    </figure>
  );
}
