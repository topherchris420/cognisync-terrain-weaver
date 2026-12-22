import { useId, useMemo } from "react";
import { lotPlan } from "@/lib/agri/lotPlan";
import type { GiPracticeId } from "@/lib/agri/gi";

const M_PER_FT = 0.3048;
/** Scale bars offered, feet. The longest that stays under a third of the drawing is used. */
const BARS_FT = [20, 50, 100, 200, 500];
/** Lettering and line weights were set for a lot about this many metres across; other lots scale them. */
const REFERENCE_M = 62;

/**
 * A schematic plan of the lot from its mapped outline, with one practice drawn
 * at its true share of the area. Patterns, not colour, tell practices apart so
 * the drawing survives a grayscale printer.
 */
export function LotPlan({ ring, practice, share = 0, label }: { ring: Array<[number, number]>; practice?: Exclude<GiPracticeId, "tree-trench">; share?: number; label: string }) {
  const uid = useId().replace(/:/g, "");
  const plan = useMemo(() => lotPlan(ring), [ring]);
  const { x, y, w, h } = plan.bounds;
  const points = plan.outline.map((p) => p.map((v) => v.toFixed(2)).join(",")).join(" ");
  const band = practice === "permeable" ? plan.centralBand(share) : null;
  const strip = practice === "bioretention" ? plan.sideStrip(share) : null;
  const reach = w + h;
  const u = Math.max(w, h) / REFERENCE_M;
  const pad = 3 * u;
  const left = x - pad;
  const base = y + h + pad + 3 * u;
  const barFt = BARS_FT.filter((ft) => ft * M_PER_FT <= Math.max(w, h) / 3).pop() ?? BARS_FT[0];
  const bar = barFt * M_PER_FT;
  const hatch = 2.4 * u;
  return (
    <svg className="lot-plan" viewBox={`${left} ${y - pad} ${Math.max(w, bar + 24 * u) + 2 * pad} ${h + 2 * pad + 8 * u}`} preserveAspectRatio="xMinYMax meet" role="img" aria-label={label}>
      <defs>
        <clipPath id={`lot-${uid}`}>
          <polygon points={points} />
        </clipPath>
        <pattern id={`hatch-${uid}`} width={hatch} height={hatch} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={hatch} height={hatch} className="lot-plan-paving" />
          <line x1="0" y1="0" x2="0" y2={hatch} className="lot-plan-hatch" strokeWidth={1.5 * u} />
        </pattern>
      </defs>
      <polygon points={points} className="lot-plan-asphalt" />
      <g clipPath={`url(#lot-${uid})`} strokeWidth={0.5 * u}>
        {strip && <rect x={strip.cx - reach} y={strip.cy - reach} width={2 * reach} height={reach + strip.depthM} transform={`rotate(${strip.deg} ${strip.cx} ${strip.cy})`} className="lot-plan-garden" />}
        {band && (
          <rect
            x={band.cx - reach}
            y={band.cy - band.halfM}
            width={2 * reach}
            height={2 * band.halfM}
            transform={`rotate(${plan.axisDeg} ${band.cx} ${band.cy})`}
            fill={`url(#hatch-${uid})`}
            className="lot-plan-band"
          />
        )}
      </g>
      <polygon points={points} className="lot-plan-outline" strokeWidth={0.5 * u} />
      <g className="lot-plan-key" aria-hidden="true" strokeWidth={0.45 * u} fontSize={4.4 * u}>
        <path d={`M${left + u},${base - 1.2 * u} v${2.4 * u} M${left + u},${base} h${bar} M${left + u + bar},${base - 1.2 * u} v${2.4 * u}`} />
        <text x={left + bar + 3.5 * u} y={base + 1.6 * u}>{barFt} ft</text>
        <g transform={`translate(${left + bar + 21 * u} ${base + 2.6 * u}) scale(${u})`}>
          <path d="M0,0 v-6.4 m-1.7,2.2 l1.7,-2.2 l1.7,2.2" strokeWidth={0.45} />
          <text x={2.8} y={-1} fontSize={4.4}>N</text>
        </g>
      </g>
    </svg>
  );
}
