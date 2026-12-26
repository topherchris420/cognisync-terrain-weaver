import { lots, type Lot } from "@/lib/city/lots";
import data from "@/lib/city/dc-blocks.json";

const [lon, lat] = data.origin;
const toMap = ([x, y]: number[]) => [(x - lon) * 111320 * Math.cos(lat * Math.PI / 180), (lat - y) * 111320];
const points = (path: number[][]) => path.map((p) => p.join(",")).join(" ");

/** Selected OSM buildings and streets. The HTML list below is the keyboard equivalent. */
export function BlockMap({ lot, choose }: { lot: Lot; choose: (lot: Lot) => void }) {
  return (
    <svg className="block-map" role="img" aria-label="Three surface lots on either side of South Capitol Street between L and M. Select by number below." viewBox="-140 -101 300 202">
      <g stroke="#384446" strokeWidth="5" fill="none">
        {data.roads.map((path, i) => <polyline key={i} points={points(path)} />)}
      </g>
      <g stroke="#435154" strokeWidth=".55" fill="#263236">
        {data.buildings.map((path, i) => <polygon key={i} points={points(path)} />)}
      </g>
      <g textAnchor="middle" fontSize="5.5" letterSpacing=".8" fill="#ccd6da" stroke="#131c20" strokeWidth="2" paintOrder="stroke">
        <text x="-52" y="-50">L ST SW</text><text x="94" y="-50">L ST SE</text>
        <text x="-52" y="69">M ST SW</text><text x="94" y="69">M ST SE</text>
        <text transform="translate(26 1) rotate(-90)">SOUTH CAPITOL ST</text>
        <text transform="translate(-108 4) rotate(-90)">HALF ST SW</text>
      </g>
      {lots.map((item, i) => {
        const active = item === lot;
        const color = active ? "#ffc814" : "#d2e2e5";
        const [x, y] = toMap([...item.stop.at].reverse());
        return (
          <g key={item.stop.id} onClick={() => choose(item)} style={{ cursor: "pointer" }}>
            <title>{item.site.name}</title>
            <polygon points={points(item.site.ring.map(toMap))} fill={color} fillOpacity={active ? 0.24 : 0.07} stroke={color} strokeWidth={active ? 1.6 : 0.8} />
            <circle cx={x} cy={y} r="10.5" fill={color} />
            <text x={x} y={y + 3.4} fill="#12191c" fontSize="10" fontWeight="700" textAnchor="middle">{i + 1}</text>
          </g>
        );
      })}
      <g fill="#f1f5f6" fontSize="6">
        <path d="M140 -83l-4 14 4-3 4 3Z" /><text x="140" y="-86" textAnchor="middle">N</text>
        <path d="M-127 86v4h50v-4" stroke="currentColor" strokeWidth="1" fill="none" /><text x="-127" y="83">50 m</text>
      </g>
    </svg>
  );
}
