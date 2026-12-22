import { useId, useMemo } from "react";
import { lotPlan } from "@/lib/agri/lotPlan";
import type { GiPracticeId } from "@/lib/agri/gi";

const PAD = 3;
const SCALE_M = 20;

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
  const left = x - PAD;
  const base = y + h + PAD + 3;
  return (
    <svg className="lot-plan" viewBox={`${left} ${y - PAD} ${w + 2 * PAD} ${h + 2 * PAD + 8}`} role="img" aria-label={label}>
      <defs>
        <clipPath id={`lot-${uid}`}>
          <polygon points={points} />
        </clipPath>
        <pattern id={`hatch-${uid}`} width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="2.4" height="2.4" className="lot-plan-paving" />
          <line x1="0" y1="0" x2="0" y2="2.4" className="lot-plan-hatch" />
        </pattern>
      </defs>
      <polygon points={points} className="lot-plan-asphalt" />
      <g clipPath={`url(#lot-${uid})`}>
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
      <polygon points={points} className="lot-plan-outline" />
      <g className="lot-plan-key" aria-hidden="true">
        <path d={`M${left + 1},${base - 1.2} v2.4 M${left + 1},${base} h${SCALE_M} M${left + 1 + SCALE_M},${base - 1.2} v2.4`} />
        <text x={left + SCALE_M + 3.5} y={base + 1.6}>{SCALE_M} m</text>
        <path d={`M${x + w - 1},${base + 2.6} v-6.4 m-1.7,2.2 l1.7,-2.2 l1.7,2.2`} />
        <text x={x + w - 6.4} y={base + 1.6}>N</text>
      </g>
    </svg>
  );
}
