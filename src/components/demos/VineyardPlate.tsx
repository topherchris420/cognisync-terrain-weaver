import { useEffect, useMemo, useRef } from "react";
import { decodeBase64, type VineyardData } from "@/lib/agri/fixtures";
import { decodeIndex } from "@/lib/agri/spectral";
import { tmForward, utmFromEpsg } from "@/lib/agri/projection";
import { ramp } from "./ramps";

export type PlateLayer = { kind: "rgb" } | { kind: "ndvi" | "ndmi"; mapIndex: number };

/**
 * The field on its own Sentinel-2 pixels: true colour for context, or a
 * mid-July index map. Each square is one 10 m cell.
 */
export function VineyardPlate({ data, layer }: { data: VineyardData; layer: PlateLayer }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { cols, rows } = data.grid;
  const rgb = useMemo(() => (data.rgb ? decodeBase64(data.rgb.data) : null), [data.rgb]);
  const outline = useMemo(() => {
    const tm = utmFromEpsg(data.grid.epsg);
    return data.site.ring
      .map(([lon, lat]) => {
        const [e, n] = tmForward(tm, lon, lat);
        return `${(e - data.grid.x0) / data.grid.cellM},${(data.grid.y0 - n) / data.grid.cellM}`;
      })
      .join(" ");
  }, [data]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !rgb) return;
    const img = ctx.createImageData(cols, rows);
    const dim = layer.kind === "rgb" ? 1 : 0.38;
    for (let p = 0; p < cols * rows; p += 1) {
      img.data[p * 4] = rgb[p * 3] * dim;
      img.data[p * 4 + 1] = rgb[p * 3 + 1] * dim;
      img.data[p * 4 + 2] = rgb[p * 3 + 2] * dim;
      img.data[p * 4 + 3] = 255;
    }
    if (layer.kind !== "rgb") {
      const map = data.maps[layer.mapIndex];
      const codes = decodeBase64(map[layer.kind]);
      const w = data.grid.mapWindow;
      for (let r = 0; r < w.rows; r += 1)
        for (let c = 0; c < w.cols; c += 1) {
          const v = decodeIndex(codes[r * w.cols + c]);
          if (!Number.isFinite(v)) continue;
          const p = (r + w.row) * cols + (c + w.col);
          const [R, G, B] = ramp(layer.kind, v);
          img.data[p * 4] = R;
          img.data[p * 4 + 1] = G;
          img.data[p * 4 + 2] = B;
        }
    }
    ctx.putImageData(img, 0, 0);
  }, [rgb, layer, data, cols, rows]);

  const caption =
    layer.kind === "rgb"
      ? `True colour, ${data.rgb?.date ?? ""}.`
      : `${layer.kind.toUpperCase()} on ${data.maps[layer.mapIndex].date}; ${layer.kind === "ndmi" ? "20 m bands shown on 10 m cells" : "10 m cells"}.`;

  return (
    <figure className="demo-plate">
      <div className="demo-plate-frame demo-plate-frame--pixels" style={{ aspectRatio: `${cols} / ${rows}` }}>
        <canvas ref={canvas} width={cols} height={rows} aria-hidden="true" />
        <svg viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" role="img" aria-label={`Sentinel-2 view of the vineyard outlined in OpenStreetMap. ${caption}`}>
          <polygon points={outline} className="demo-field-outline" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <figcaption>
        {caption} Outline: OpenStreetMap vineyard polygon, not checked on the ground. Contains modified Copernicus Sentinel data, processed by ESA, via Element 84 Earth Search. © OpenStreetMap contributors.
      </figcaption>
    </figure>
  );
}
