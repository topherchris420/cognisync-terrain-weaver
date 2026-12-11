import { useId, useMemo, useState } from "react";
import type { GiAllocation } from "@/lib/agri/gi";

const Z = 19;
const TILE = 256;
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";

function project(lon: number, lat: number): [number, number] {
  const s = TILE * 2 ** Z;
  const x = ((lon + 180) / 360) * s;
  const sin = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s;
  return [x, y];
}

function pointIn(x: number, y: number, ring: Array<[number, number]>) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * The real lot on aerial imagery, with a schematic retrofit drawn over it in
 * revision purple. Placement is schematic: it shows how much of the lot each
 * practice takes, not where a designer would put it.
 */
export function LotPlate({ ring, lat, allocations, areaM2 }: { ring: Array<[number, number]>; lat: number; allocations: GiAllocation[]; areaM2: number }) {
  const uid = useId().replace(/:/g, "");
  const [split, setSplit] = useState(50);
  const geo = useMemo(() => {
    // Web Mercator pixels at zoom 19 run to ~1.3e8, past float32 precision,
    // which browsers use for SVG geometry. Re-origin everything on the first
    // tile so the drawing stays in small local numbers.
    const world = ring.map(([lon, la]) => project(lon, la));
    const pad = 70;
    const tx0 = Math.floor((Math.min(...world.map((p) => p[0])) - pad) / TILE);
    const ty0 = Math.floor((Math.min(...world.map((p) => p[1])) - pad) / TILE);
    const pts = world.map(([x, y]) => [x - tx0 * TILE, y - ty0 * TILE] as [number, number]);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs) - pad;
    const maxX = Math.max(...xs) + pad;
    const minY = Math.min(...ys) - pad;
    const maxY = Math.max(...ys) + pad;
    const tiles: Array<{ x: number; y: number; col: number; row: number }> = [];
    for (let row = Math.floor(minY / TILE); row <= Math.floor(maxY / TILE); row += 1)
      for (let col = Math.floor(minX / TILE); col <= Math.floor(maxX / TILE); col += 1) tiles.push({ x: tx0 + col, y: ty0 + row, col, row });
    let perimeter = 0;
    for (let i = 1; i < pts.length; i += 1) perimeter += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    // Inside-cells of a coarse raster, for placing the permeable band by area.
    const cells: Array<[number, number]> = [];
    const step = 2;
    for (let y = Math.min(...ys); y <= Math.max(...ys); y += step)
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += step) if (pointIn(x, y, pts)) cells.push([x, y]);
    const cy = cells.reduce((s, c) => s + c[1], 0) / Math.max(1, cells.length);
    // Longest edge, for the tree line.
    let longest = 0;
    let edge: [[number, number], [number, number]] = [pts[0], pts[1]];
    for (let i = 1; i < pts.length; i += 1) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (l > longest) {
        longest = l;
        edge = [pts[i - 1], pts[i]];
      }
    }
    return { pts, minX, minY, w: maxX - minX, h: maxY - minY, tiles, perimeter, cells, cy, edge, polyArea: cells.length * step * step };
  }, [ring]);

  const pxPerM2 = geo.polyArea / areaM2;
  const share = (id: GiAllocation["practice"]) => allocations.find((a) => a.practice === id)?.footprintShare ?? 0;
  const bandWidth = (2 * share("bioretention") * geo.polyArea) / geo.perimeter;
  const permeableCells = useMemo(() => {
    const n = Math.round(share("permeable") * geo.cells.length);
    if (n <= 0) return null;
    const sorted = [...geo.cells].sort((a, b) => Math.abs(a[1] - geo.cy) - Math.abs(b[1] - geo.cy)).slice(0, n);
    const ys = sorted.map((c) => c[1]);
    return { y0: Math.min(...ys) - 1, y1: Math.max(...ys) + 1 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, allocations]);
  const trees = useMemo(() => {
    const footprint = share("tree-trench") * areaM2;
    const count = footprint > 0 ? Math.max(1, Math.round(footprint / 9)) : 0;
    const [[x0, y0], [x1, y1]] = geo.edge;
    const len = Math.hypot(x1 - x0, y1 - y0);
    // Inward normal: towards the centroid.
    const cx = geo.pts.reduce((s, p) => s + p[0], 0) / geo.pts.length;
    const cyy = geo.pts.reduce((s, p) => s + p[1], 0) / geo.pts.length;
    let nx = -(y1 - y0) / len;
    let ny = (x1 - x0) / len;
    if ((cx - x0) * nx + (cyy - y0) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const inset = 9;
    return Array.from({ length: count }, (_, i) => {
      const t = (i + 0.5) / count;
      return [x0 + (x1 - x0) * t + nx * inset, y0 + (y1 - y0) * t + ny * inset] as [number, number];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, allocations, areaM2]);

  const poly = geo.pts.map((p) => p.join(",")).join(" ");
  const splitX = geo.minX + (split / 100) * geo.w;
  const treeR = Math.sqrt((9 * pxPerM2) / Math.PI) * 0.9;

  return (
    <figure className="demo-plate">
      <div className="demo-plate-frame">
        <svg viewBox={`${geo.minX} ${geo.minY} ${geo.w} ${geo.h}`} role="img" aria-label="Aerial photo of the parking field with the outline from OpenStreetMap; to the right of the divider, the hypothetical retrofit is drawn in purple.">
          <defs>
            <clipPath id={`lot-${uid}`}>
              <polygon points={poly} />
            </clipPath>
            <clipPath id={`after-${uid}`}>
              <rect x={splitX} y={geo.minY} width={geo.minX + geo.w - splitX} height={geo.h} />
            </clipPath>
            <pattern id={`perm-${uid}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" className="demo-lot-hatch" />
            </pattern>
          </defs>
          {geo.tiles.map((t) => (
            <image key={`${t.x}-${t.y}`} href={`${ESRI}/${Z}/${t.y}/${t.x}`} x={t.col * TILE} y={t.row * TILE} width={TILE + 1} height={TILE + 1} preserveAspectRatio="none" />
          ))}
          <polygon points={poly} className="demo-lot-outline" />
          <g clipPath={`url(#after-${uid})`}>
            <g clipPath={`url(#lot-${uid})`}>
              {permeableCells && <rect x={geo.minX} y={permeableCells.y0} width={geo.w} height={permeableCells.y1 - permeableCells.y0} fill={`url(#perm-${uid})`} className="demo-lot-permeable" />}
              {bandWidth > 0 && <polygon points={poly} className="demo-lot-bio" strokeWidth={bandWidth} />}
            </g>
            {trees.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={treeR} className="demo-lot-tree" />
            ))}
          </g>
          <line x1={splitX} x2={splitX} y1={geo.minY} y2={geo.minY + geo.h} className="demo-split" />
        </svg>
        <span className="demo-plate-tag demo-plate-tag--left">Today</span>
        <span className="demo-plate-tag demo-plate-tag--right">Hypothetical retrofit</span>
      </div>
      <label className="demo-split-control">
        <span>Slide to compare today with the retrofit</span>
        <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} />
      </label>
      <figcaption>
        Purple marks what does not exist: bioretention as a planted edge, permeable pavement as hatching, trees as circles. Placement is schematic. Imagery: Esri, Maxar, Earthstar Geographics and the GIS User Community. Outline © OpenStreetMap contributors.
      </figcaption>
    </figure>
  );
}
