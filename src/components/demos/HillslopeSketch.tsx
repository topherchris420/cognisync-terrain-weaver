import { useMemo } from "react";
import { mulberry32 } from "@/lib/agri/changepoint";

/**
 * An illustrative hillslope in profile. Ground cover is drawn as tufts whose
 * density follows the strategy's cover; runoff and sediment arrows scale
 * with the model's estimates. It stands for no real place.
 */
export function HillslopeSketch({
  coverPct,
  shrubs,
  contour,
  runoffShare,
  soilLossRatio,
  label,
}: {
  coverPct: number;
  shrubs: boolean;
  contour: boolean;
  runoffShare: number;
  soilLossRatio: number;
  label: string;
}) {
  const W = 640;
  const H = 300;
  const surface = (x: number) => 70 + (x / W) * 150 + 10 * Math.sin(x / 70);
  const tufts = useMemo(() => {
    const rng = mulberry32(7);
    const all = Array.from({ length: 160 }, () => rng() * W);
    return all.map((x, i) => ({ x, keep: i / all.length < coverPct / 100, h: 6 + rng() * 6 }));
  }, [coverPct]);
  const shrubXs = shrubs ? [90, 190, 300, 410, 520] : [];
  const bunds = contour ? [170, 330, 490] : [];
  const ground = `M0,${surface(0)} ${Array.from({ length: 33 }, (_, i) => `L${i * 20},${surface(i * 20)}`).join(" ")} L${W},${H} L0,${H} Z`;
  const runoffW = 2 + 14 * Math.min(1, runoffShare);
  const sedimentR = 6 + 26 * Math.sqrt(Math.min(1.2, soilLossRatio));

  return (
    <figure className="demo-plate">
      <div className="demo-plate-frame demo-plate-frame--sketch">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
          {Array.from({ length: 14 }, (_, i) => (
            <line key={i} x1={30 + i * 44} y1={10} x2={20 + i * 44} y2={34} className="demo-rain" />
          ))}
          <path d={ground} className="demo-ground" />
          {bunds.map((x) => (
            <path key={x} d={`M${x - 14},${surface(x - 14) + 1} Q${x},${surface(x) - 14} ${x + 14},${surface(x + 14) + 1}`} className="demo-bund" />
          ))}
          {tufts
            .filter((t) => t.keep)
            .map((t, i) => (
              <path key={i} d={`M${t.x - 3},${surface(t.x)} L${t.x},${surface(t.x) - t.h} L${t.x + 3},${surface(t.x)}`} className="demo-tuft" />
            ))}
          {shrubXs.map((x) => (
            <g key={x}>
              <line x1={x} x2={x} y1={surface(x)} y2={surface(x) - 22} className="demo-stem" />
              <circle cx={x} cy={surface(x) - 30} r={13} className="demo-shrub" />
            </g>
          ))}
          <path d={`M120,${surface(120) + 8} Q360,${surface(360) + 10} 580,${surface(580) + 10}`} className="demo-runoff" strokeWidth={runoffW} markerEnd="url(#arrow)" />
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className="demo-arrowhead" />
            </marker>
          </defs>
          <ellipse cx={612} cy={surface(612) + 6} rx={sedimentR} ry={sedimentR * 0.35} className="demo-sediment" />
          <text x={612} y={surface(612) + 30 + sedimentR * 0.3} textAnchor="end" className="demo-sketch-note">
            sediment leaving the slope
          </text>
          <text x={14} y={H - 14} className="demo-sketch-note">
            Illustrative hillslope, not a real place
          </text>
        </svg>
      </div>
      <figcaption>Tufts show ground cover; the water arrow and the sediment heap scale with the estimates below. Drawn, not measured.</figcaption>
    </figure>
  );
}
