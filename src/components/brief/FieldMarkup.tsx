import { useEffect, useId, useMemo, useState } from "react";
import { compass, halfFeet, slopePercent } from "@/lib/agri/groundRecords";
import { besideArrow } from "@/lib/agri/lotPlan";
import { FRAME, IMAGERY_CREDIT, imageryZoom, markup } from "@/lib/agri/markup";
import type { BriefSite } from "@/lib/agri/parkingFieldBrief";
import { SITE } from "@/lib/site";

const IMAGERY_TIMEOUT_MS = 20_000;
/** Room under the photograph for the scale bar and north arrow, inches. */
const STRIP_IN = 0.45;
const BAR_IN = 3;

/** Symbols to draw, so two people's sheets read the same way. */
const KEY: Array<[label: string, path: string]> = [
  ["Inlet or drain", "M2,2 h12 v12 h-12 z M2,2 l12,12 M14,2 l-12,12"],
  ["Which way water runs", "M1,8 h13 M10,4 l4,4 l-4,4"],
  ["Ponding or low spot", "M1,5 q3.5,-4 7,0 t7,0 M1,11 q3.5,-4 7,0 t7,0"],
  ["Utility or structure", "M8,2 a6,6 0 1,0 0.01,0 z M8,5 v6 M5,8 h6"],
  ["Place to test soil", "M8,2 l7,12 h-14 z"],
];

export type MarkupStatus = "loading" | "ready" | "partial";

/**
 * The lot over its aerial photograph, to scale, for drawing on in the field.
 * It shows no option and no model number: nothing here is proposed.
 */
export function FieldMarkup({ site, query, onStatus }: { site: BriefSite; query: string; onStatus: (status: MarkupStatus) => void }) {
  const clip = useId().replace(/:/g, "");
  const plan = useMemo(() => markup(site.ring.slice(0, -1)), [site.ring]);
  const [zoom, setZoom] = useState<number | null>(null);
  const [settled, setSettled] = useState<Record<string, boolean>>({});
  const [expired, setExpired] = useState(false);
  const tiles = useMemo(() => (zoom === null ? [] : plan.tiles(zoom)), [plan, zoom]);

  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    setZoom(null);
    setSettled({});
    setExpired(false);
    const timer = setTimeout(() => {
      controller.abort();
      setExpired(true);
    }, IMAGERY_TIMEOUT_MS);
    imageryZoom(plan, controller.signal)
      // Without an answer about coverage, use a zoom that nearly everywhere has.
      .catch(() => Math.min(plan.zoom, 18))
      .then((z) => live && setZoom(z));
    return () => {
      live = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [plan]);

  const loaded = tiles.filter((t) => settled[t.key]).length;
  const done = zoom !== null && tiles.every((t) => t.key in settled);
  const status: MarkupStatus = done ? (loaded === tiles.length ? "ready" : "partial") : expired ? "partial" : "loading";
  useEffect(() => onStatus(status), [status, onStatus]);

  const { feetPerInch, w, h, corners } = plan;
  const pt = feetPerInch / 72;
  const { grade } = site;
  const bearing = grade?.bearing ?? null;
  const middle = [corners.reduce((s, c) => s + c[0], 0) / corners.length, corners.reduce((s, c) => s + c[1], 0) / corners.length];
  const points = corners.map((c) => c.map((v) => v.toFixed(2)).join(",")).join(" ");
  const cornerLabel = (index: number, text: string) => {
    const [x, y] = corners[index];
    return (
      <g className="markup-corner">
        <circle cx={x} cy={y} r={3 * pt} strokeWidth={1.2 * pt} />
        <text x={x} y={y + (y < h / 2 ? -7 : 14) * pt} textAnchor={x < w / 2 ? "start" : "end"} fontSize={9.5 * pt} strokeWidth={3 * pt}>
          {text}
        </text>
      </g>
    );
  };
  const base = h + 0.17 * feetPerInch;
  return (
    <article className="field-sheet markup-sheet" aria-labelledby="markup-title">
      <div className="markup-head">
        <div>
          <p>Mannahatta field mark-up sheet</p>
          <h2 id="markup-title">{site.name}</h2>
          <p>{site.location}</p>
        </div>
        <dl>
          {["Visited", "By", "Weather, last rain"].map((label) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd />
            </div>
          ))}
        </dl>
      </div>
      <p className="field-sheet-boundary">
        <strong>For notes on site. Not a survey or construction drawing.</strong> The outline is approximate, and the photograph can be years old or off by several feet.
      </p>
      <svg
        className="markup-drawing"
        viewBox={`0 0 ${w} ${h + STRIP_IN * feetPerInch}`}
        style={{ aspectRatio: `${FRAME.w} / ${FRAME.h + STRIP_IN}` }}
        role="img"
        aria-label={`Aerial photograph of the lot with its outline, north up, at 1 inch to ${feetPerInch} feet.${bearing !== null ? ` The ground falls to the ${compass(bearing)}.` : ""}`}
      >
        <clipPath id={clip}>
          <rect width={w} height={h} />
        </clipPath>
        <rect width={w} height={h} className="markup-blank" />
        <g clipPath={`url(#${clip})`}>
          {tiles.map((t) => (
            <image
              key={t.key}
              href={t.href}
              x={t.x}
              y={t.y}
              // A hair of overlap, or the seams show in print.
              width={t.w * 1.002}
              height={t.h * 1.002}
              preserveAspectRatio="none"
              onLoad={() => setSettled((s) => ({ ...s, [t.key]: true }))}
              onError={() => setSettled((s) => ({ ...s, [t.key]: false }))}
            />
          ))}
          <polygon points={points} className="markup-outline-case" strokeWidth={3.6 * pt} />
          <polygon points={points} className="markup-outline" strokeWidth={1.5 * pt} />
          {bearing !== null && grade?.slope != null && (
            <g transform={`translate(${middle[0]} ${middle[1]}) scale(${pt})`} className="markup-fall">
              {["case", "line"].map((layer) => (
                <path key={layer} data-layer={layer} d="M0,26 V-26 M-8,-14 L0,-26 L8,-14" transform={`rotate(${bearing})`} />
              ))}
              <text {...besideArrow(bearing, 14, 7.5)} fontSize={10.5} strokeWidth={3}>
                {slopePercent(grade.slope)}
              </text>
            </g>
          )}
          {grade && grade.cornerDropFt >= 0.5 && (
            <>
              {cornerLabel(grade.highCorner, "High corner")}
              {cornerLabel(grade.lowCorner, `Low corner, ${halfFeet(grade.cornerDropFt)} below`)}
            </>
          )}
        </g>
        <rect width={w} height={h} className="markup-frame" strokeWidth={0.75 * pt} />
        <g className="markup-scale" strokeWidth={0.9 * pt} fontSize={8.5 * pt}>
          <path d={`M${pt},${base} h${BAR_IN * feetPerInch} ${Array.from({ length: BAR_IN + 1 }, (_, i) => `M${pt + i * feetPerInch},${base - 4 * pt} v${8 * pt}`).join(" ")}`} />
          {Array.from({ length: BAR_IN + 1 }, (_, i) => (
            <text key={i} x={pt + i * feetPerInch} y={base + 14 * pt} textAnchor={i === 0 ? "start" : "middle"}>
              {i * feetPerInch}
              {i === BAR_IN && " ft"}
            </text>
          ))}
          <text x={pt + (BAR_IN + 0.35) * feetPerInch} y={base + 3 * pt}>
            1 in = {feetPerInch} ft when printed at 100%. Check with a ruler.
          </text>
          <g transform={`translate(${w - 10 * pt} ${base + 13 * pt}) scale(${pt})`}>
            <path d="M0,0 V-20 M-4,-13 L0,-20 L4,-13" strokeWidth={1.1} />
            <text x={-15} y={-5} fontSize={10}>
              N
            </text>
          </g>
        </g>
      </svg>
      {status === "partial" && <p className="markup-missing">Some or all of the photograph did not load. The outline and scale are still right.</p>}
      <ul className="markup-key" aria-label="Symbols to draw">
        {KEY.map(([label, path]) => (
          <li key={label}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d={path} />
            </svg>
            {label}
          </li>
        ))}
      </ul>
      <footer>
        <p>
          {grade ? `High and low corners${bearing !== null ? " and the arrow" : ""} come from USGS lidar${grade.year ? `, ${grade.year}` : ""}, not a survey. ` : "No lidar heights were available for this sheet. "}
          {site.credit} {IMAGERY_CREDIT}.
        </p>
        <p>
          Reopen: <a href={`${SITE.appUrl}${site.path}?${query}`}>{`${SITE.appUrl}${site.path}?${query}`.replace("https://", "")}</a>
        </p>
      </footer>
    </article>
  );
}
