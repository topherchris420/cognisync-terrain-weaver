import { useId, useMemo } from "react";
import { lotPlan, type LotPlanGeometry } from "@/lib/agri/lotPlan";
import { percent, type FieldBrief, type FieldOptionId } from "@/lib/agri/parkingFieldBrief";

type Point = [number, number];
const rad = Math.PI / 180;
const tilt = 0.62;
const points = (path: Point[]) => path.map(([x, y]) => `${x},${y}`).join(" ");

/** Keep the long axis diagonal and the garden towards the reader. An affine
 * projection preserves the two area shares computed in the flat plan. */
function axonometric(plan: LotPlanGeometry) {
  const turn = -25 - plan.axisDeg;
  const angle = turn + (Math.cos((turn + plan.sideStrip(0).deg) * rad) > 0 ? 180 : 0);
  const c = Math.cos(angle * rad);
  const s = Math.sin(angle * rad);
  const rim = plan.outline.map(([x, y]): Point => [x * c - y * s, (x * s + y * c) * tilt]);
  const xs = rim.map(([x]) => x);
  const ys = rim.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const w = Math.max(...xs) - left;
  const h = Math.max(...ys) - top;
  const u = Math.max(w, h) / 100;

  // Illustrative tree symbols along the far edge. Intersect each column with
  // the polygon, using just the first interior span even on a concave lot.
  const row: Point[] = [];
  for (let x = left + 7 * u; x < left + w - 4 * u; x += 11 * u) {
    const cuts: number[] = [];
    rim.slice(1).forEach(([bx, by], i) => {
      const [ax, ay] = rim[i];
      if (ax > x !== bx > x) cuts.push(ay + ((by - ay) * (x - ax)) / (bx - ax));
    });
    cuts.sort((a, b) => a - b);
    if (cuts.length >= 2) row.push([x, cuts[0] + Math.min(2 * u, (cuts[1] - cuts[0]) / 2)]);
  }
  row.sort((a, b) => a[1] - b[1]);
  return { angle, rim, row, u, viewBox: `${left - 5 * u} ${top - 13 * u} ${w + 10 * u} ${h + 21 * u}` };
}

type Props = { brief: FieldBrief; option: FieldOptionId | "today"; trees: boolean };

/** The footprint follows the field brief. Striping, slab and trees are graphic
 * conventions, never inputs to the runoff, cost or parking calculations. */
export function LotConcept({ brief, option, trees }: Props) {
  const id = useId().replace(/:/g, "");
  const { ring, grade, name } = brief.site;
  const plan = useMemo(() => lotPlan(ring, grade?.bearing ?? null), [ring, grade?.bearing]);
  const { angle, rim, row, u, viewBox } = useMemo(() => axonometric(plan), [plan]);
  const treatment = brief.options.find((o) => o.id === option);
  const share = treatment?.allocation.footprintShare ?? 0;
  const strip = option === "edges" ? plan.sideStrip(share) : null;
  const band = option === "permeable" ? plan.centralBand(share) : null;
  const reach = plan.bounds.w + plan.bounds.h;
  const label = treatment ? `${treatment.label} on ${percent(share)} of the lot` : "Asphalt baseline";
  const url = (key: string) => `url(#${id}-${key})`;

  return (
    <svg role="img" aria-labelledby={`${id}-title`} aria-describedby={`${id}-desc`} viewBox={viewBox} width="100%" height="100%" style={{ display: "block" }}>
      <title id={`${id}-title`}>{name}. {label}{trees ? " with an imagined tree row" : ""}.</title>
      <desc id={`${id}-desc`}>Angled sketch of the lot outline. Markings and planting positions are illustrative. Trees do not affect the screening estimates.</desc>
      <defs>
        <clipPath id={`${id}-lot`}><polygon points={points(plan.outline)} /></clipPath>
        <clipPath id={`${id}-rim`}><polygon points={points(rim)} /></clipPath>
        <linearGradient id={`${id}-asphalt`} x2="0" y2="1">
          <stop stopColor="#555f65" />
          <stop offset="1" stopColor="#313a42" />
        </linearGradient>
        <pattern id={`${id}-lines`} width={4 * u} height={28 * u} viewBox="0 0 4 28" patternUnits="userSpaceOnUse" patternTransform={`rotate(${plan.axisDeg})`}>
          <path d="M2 5V23M0 14H4" fill="none" stroke="#e3ecf0" strokeOpacity=".52" strokeWidth=".23" />
          <path d="M1 .5H3" stroke="#f5dc96" strokeOpacity=".55" strokeWidth=".28" />
        </pattern>
        <pattern id={`${id}-pavers`} width={3 * u} height={3 * u} viewBox="0 0 3 3" patternUnits="userSpaceOnUse">
          <rect width="3" height="3" fill="#6ac7ed" />
          <path d="M0 .1H3M0 1.6H3M.1 0V1.6M1.6 1.6V3" stroke="#285976" strokeWidth=".21" />
        </pattern>
        <pattern id={`${id}-sedges`} width={4 * u} height={4 * u} viewBox="0 0 4 4" patternUnits="userSpaceOnUse">
          <rect width="4" height="4" fill="#baf49b" />
          <path d="M.3 .5L1 1.7L1.9 .5M1 1.7V.2M2.3 2.5L3 3.7L3.9 2.5M3 3.7V2.2" fill="none" stroke="#488347" strokeWidth=".3" />
        </pattern>
        <radialGradient id={`${id}-leaf`} cx=".32" cy=".24" r=".8">
          <stop stopColor="#dcfbb3" />
          <stop offset=".55" stopColor="#8fd681" />
          <stop offset="1" stopColor="#36765c" />
        </radialGradient>
        <g id={`${id}-tree`}>
          <path d="M0 0V-6M0-3L-1.8-5M0-4L2-6" stroke="#e4daad" strokeWidth=".52" fill="none" />
          <path d="M-3-6Q-5-8-3.4-9.4Q-3-12-1-11.6Q1-13 2.4-11Q5-10 3.8-8Q4.4-6 2.4-5.5Q1-4-1-5Q-2.6-4.4-3-6Z" fill={url("leaf")} />
          <path d="M-2.8-9Q-2.4-11-1-10.7M-.5-8.5Q0-9.6 1-9" stroke="#f4ffd3" strokeWidth=".35" strokeLinecap="round" fill="none" />
        </g>
      </defs>
      <polygon points={points(rim)} transform={`translate(${u} ${4 * u})`} fill="#000" opacity=".35" />
      {rim.slice(1).map(([x, y], i) => {
        const [a, b] = rim[i];
        return <path key={i} d={`M${a} ${b}L${x} ${y}v${2.8 * u}L${a} ${b + 2.8 * u}Z`} fill={y > b ? "#46525a" : "#253039"} stroke="#728088" strokeWidth={0.12 * u} />;
      })}
      <polygon points={points(rim)} fill={url("asphalt")} />
      <g transform={`scale(1 ${tilt}) rotate(${angle})`} clipPath={url("lot")}>
        <polygon points={points(plan.outline)} fill={url("lines")} />
        {strip && <rect x={-reach} y={-reach} width={2 * reach} height={reach + strip.depthM} transform={`translate(${strip.cx} ${strip.cy}) rotate(${strip.deg})`} fill={url("sedges")} />}
        {band && <rect x={-reach} y={-band.halfM} width={2 * reach} height={2 * band.halfM} transform={`translate(${band.cx} ${band.cy}) rotate(${plan.axisDeg})`} fill={url("pavers")} />}
      </g>
      {trees && <g clipPath={url("rim")} fill="#081c1e" opacity=".52">
        {row.map(([x, y], i) => <ellipse key={i} transform={`translate(${x} ${y}) rotate(22) scale(${u})`} cx="4" rx="5" ry="1.9" />)}
      </g>}
      <polygon points={points(rim)} fill="none" stroke="#ffc814" strokeWidth={0.55 * u} strokeLinejoin="round" />
      {trees && row.map(([x, y], i) => <use key={i} href={`#${id}-tree`} transform={`translate(${x} ${y}) scale(${u * (1 - (i % 3) * 0.08)})`} />)}
    </svg>
  );
}
