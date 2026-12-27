import { useEffect, useRef, useState } from "react";
import maplibregl, { type GeoJSONSource, type Map as MLMap, type Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Crosshair } from "lucide-react";
import { IMAGERY_CREDIT, IMAGERY_TILES } from "@/lib/agri/markup";
import { addCorner } from "@/lib/agri/outlineEdits";
import { MAX_CORNERS, type LngLat } from "@/lib/agri/siteBrief";

const SOURCE = "lot-outline";
/** The lower 48 states, before anybody has searched. */
const START = { center: [-96, 38.5] as LngLat, zoom: 3.2 };
/** Corners cannot be placed usefully from further out than this. */
const MARKING_ZOOM = 15;
const FIRST_TILE_MS = 15_000;

const shape = (corners: LngLat[]): GeoJSON.Feature => ({
  type: "Feature",
  properties: {},
  geometry: corners.length > 2 ? { type: "Polygon", coordinates: [[...corners, corners[0]]] } : { type: "LineString", coordinates: corners.length > 1 ? corners : [] },
});

/**
 * Satellite imagery with an outline drawn corner by corner. A corner goes
 * where the visitor taps, or under the fixed crosshair, so a phone or a
 * keyboard can place one as exactly as a mouse. On a side, it splits that side.
 */
export default function OutlineMap({
  corners,
  onChange,
  selected,
  onSelect,
  target,
}: {
  corners: LngLat[];
  /** Changes that share a run, such as the steps of one drag, are undone together. */
  onChange: (corners: LngLat[], run?: string) => void;
  selected: number | null;
  onSelect: (index: number) => void;
  target: { center: LngLat; zoom: number } | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const latest = useRef({ corners, onChange, onSelect });
  latest.current = { corners, onChange, onSelect };
  const drags = useRef(0);
  const firstTarget = useRef(target);
  const [zoom, setZoom] = useState(firstTarget.current?.zoom ?? START.zoom);
  const [problem, setProblem] = useState<string | null>(null);

  const add = (at: LngLat) => {
    const now = latest.current;
    const map = mapRef.current;
    if (map && now.corners.length < MAX_CORNERS) now.onChange(addCorner(now.corners, at, (c) => map.project(c)));
  };
  const addAtCrosshair = () => {
    const map = mapRef.current;
    if (map && map.getZoom() >= MARKING_ZOOM) add(map.getCenter().toArray() as LngLat);
  };

  useEffect(() => {
    if (!containerRef.current) return;
    let map: MLMap;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: {
          version: 8,
          sources: { imagery: { type: "raster", tiles: [IMAGERY_TILES], tileSize: 256, maxzoom: 19, attribution: IMAGERY_CREDIT } },
          layers: [{ id: "imagery", type: "raster", source: "imagery" }],
        },
        center: firstTarget.current?.center ?? START.center,
        zoom: firstTarget.current?.zoom ?? START.zoom,
        maxZoom: 21,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        // A second tap is another corner, not a zoom.
        doubleClickZoom: false,
      });
    } catch {
      setProblem("This browser could not start the map. Try another browser, or open the Queens example.");
      return;
    }
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.getCanvas().setAttribute("aria-label", "Satellite map. Arrow keys move it, plus and minus zoom, Enter adds a corner at the crosshair.");
    const draw = () => (map.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(shape(latest.current.corners));
    map.on("load", () => {
      map.addSource(SOURCE, { type: "geojson", data: shape(latest.current.corners) });
      map.addLayer({ id: "lot-fill", type: "fill", source: SOURCE, filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#ffffff", "fill-opacity": 0.18 } });
      map.addLayer({ id: "lot-casing", type: "line", source: SOURCE, paint: { "line-color": "#0b100f", "line-width": 6, "line-opacity": 0.6 } });
      map.addLayer({ id: "lot-line", type: "line", source: SOURCE, paint: { "line-color": "#ffc814", "line-width": 3 } });
      draw();
    });
    map.on("zoom", () => setZoom(map.getZoom()));
    map.on("click", (e) => {
      if ((e.originalEvent.target as HTMLElement).closest?.(".outline-corner")) return;
      if (map.getZoom() >= MARKING_ZOOM) add(e.lngLat.toArray() as LngLat);
    });
    map.getCanvas().addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      addAtCrosshair();
    });
    // A blocked or hung tile host reports nothing on its own.
    const slow = setTimeout(() => setProblem("Satellite imagery has not loaded. Check the connection, then reload the page."), FIRST_TILE_MS);
    map.on("data", (e) => {
      if (e.dataType === "source" && "sourceId" in e && e.sourceId === "imagery" && "tile" in e && e.tile) {
        clearTimeout(slow);
        setProblem(null);
      }
    });
    return () => {
      clearTimeout(slow);
      markersRef.current = [];
      mapRef.current = null;
      map.remove();
    };
    // The map is made once; later props reach it through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!target || target === firstTarget.current) return;
    mapRef.current?.jumpTo({ center: target.center, zoom: target.zoom });
  }, [target]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = markersRef.current;
    while (markers.length > corners.length) markers.pop()!.remove();
    while (markers.length < corners.length) {
      const i = markers.length;
      const el = document.createElement("button");
      el.type = "button";
      el.className = "outline-corner";
      el.setAttribute("aria-label", `Corner ${i + 1}. Arrow keys move it, Delete removes it, Enter selects it.`);
      const marker = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(corners[i]).addTo(map);
      const move = (to: LngLat, run: string) => latest.current.onChange(latest.current.corners.map((c, n) => (n === i ? to : c)), run);
      marker.on("dragstart", () => (drags.current += 1));
      marker.on("drag", () => move(marker.getLngLat().toArray() as LngLat, `drag-${drags.current}`));
      el.addEventListener("click", () => latest.current.onSelect(i));
      el.addEventListener("keydown", (e) => {
        const step = e.shiftKey ? 10 : 1;
        const shift = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (shift) {
          const p = map.project(marker.getLngLat());
          move(map.unproject([p.x + shift[0], p.y + shift[1]]).toArray() as LngLat, `nudge-${i}`);
        } else if (e.key === "Delete" || e.key === "Backspace") {
          latest.current.onChange(latest.current.corners.filter((_, n) => n !== i));
          map.getCanvas().focus();
        } else return;
        e.preventDefault();
        e.stopPropagation();
      });
      markers.push(marker);
    }
    markers.forEach((m, i) => m.setLngLat(corners[i]));
    (map.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(shape(corners));
  }, [corners]);

  useEffect(() => {
    markersRef.current.forEach((m, i) => m.getElement().setAttribute("aria-pressed", String(i === selected)));
  }, [corners, selected]);

  const close = zoom >= MARKING_ZOOM;
  return (
    <div className="outline-map">
      <div ref={containerRef} className="outline-map-canvas" />
      {close && <Crosshair className="outline-crosshair" aria-hidden="true" />}
      {problem ? (
        <p className="outline-map-note" role="alert">{problem}</p>
      ) : (
        (!close || !corners.length) && (
          <p className="outline-map-note">{close ? "Tap or click each corner of the pavement, in order." : "Search for the lot, or zoom in until you can see parking stalls."}</p>
        )
      )}
      <button type="button" className="outline-add" disabled={!close || corners.length >= MAX_CORNERS} onClick={addAtCrosshair}>
        Add corner at the crosshair
      </button>
    </div>
  );
}
