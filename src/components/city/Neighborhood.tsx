import { useCallback, useEffect, useRef, useState } from "react";
import { lotById, lots, stops, type Lot } from "@/lib/city/lots";
import { BlockMap } from "./BlockMap";
import viewer from "./viewer.html?raw";

type Mode = "local" | "opening" | "ready" | "failed";

function buildingLabel(value: unknown) {
  if (!value || typeof value !== "object" || !("at" in value) || !("name" in value)) return "";
  const { at, name } = value;
  if (typeof name !== "string" || !Array.isArray(at) || at.length !== 2 || !at.every(Number.isFinite)) return "";
  const [lat, lon] = at;
  if (Math.abs(lat - 38.871) > 0.065 || Math.abs(lon + 77.011) > 0.08) return "";
  return (name.slice(0, 70) || "Building") + " · " + lat.toFixed(5) + ", " + lon.toFixed(5);
}

export function Neighborhood({ lot, choose }: { lot: Lot; choose: (lot: Lot) => void }) {
  const [mode, setMode] = useState<Mode>("local");
  const [partial, setPartial] = useState(false);
  const [building, setBuilding] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const online = mode === "opening" || mode === "ready";
  const start = useCallback(() => {
    frame.current?.contentWindow?.postMessage({ type: "start", id: lot.stop.id, stops }, "*");
  }, [lot]);

  useEffect(() => {
    if (!online) return;
    const receive = (event: MessageEvent) => {
      if (event.origin !== "null" || !frame.current || event.source !== frame.current.contentWindow) return;
      const { type, value } = event.data ?? {};
      if (type === "ready") setMode("ready");
      if (type === "error") setMode("failed");
      if (type === "tiles") setPartial(value === true);
      if (type === "building") setBuilding(buildingLabel(value));
      if (type === "lot") {
        const selected = lotById(value);
        if (selected) choose(selected);
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [online, choose]);

  useEffect(() => {
    setBuilding("");
    frame.current?.contentWindow?.postMessage({ type: "select", id: lot.stop.id }, "*");
  }, [lot]);

  useEffect(() => {
    if (mode !== "opening") return;
    const timer = setTimeout(() => setMode("failed"), 120000);
    return () => clearTimeout(timer);
  }, [mode]);

  return (
    <section className="city-context" aria-labelledby="map-heading">
      <div className="city-row">
        <h2 id="map-heading">South Capitol Street</h2>
        <button className="city-open" type="button" onClick={() => {
          setPartial(false);
          setBuilding("");
          setMode(online ? "local" : "opening");
        }}>
          {online ? "Show street plan" : mode === "failed" ? "Retry 3D" : "Explore in 3D"}
        </button>
      </div>
      <div className="city-map">
        {online ? (
          <iframe ref={frame} title="OpenCities 3D neighborhood" srcDoc={viewer} sandbox="allow-scripts allow-popups" referrerPolicy="no-referrer" onLoad={start} />
        ) : (
          <BlockMap lot={lot} choose={choose} />
        )}
      </div>
      <p className="city-credit">
        <a href="https://opencities.dev/">OpenCities</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a>
        {online && <> · <a href="https://opendata.dc.gov/">© DC GIS</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>) · USDA NAIP</>}
      </p>
      <div className="city-switch" role="group" aria-label="Choose a parking lot">
        {lots.map((item, i) => (
          <button key={item.stop.id} type="button" aria-pressed={item === lot} onClick={() => choose(item)}><span>{i + 1}</span>{item.site.name}</button>
        ))}
      </div>
      <p className="city-note" role="status">
        {mode === "local" && "Selected streets and buildings. Explore in 3D loads William’s OpenCities viewer and map files from opencities.dev and maps.opencities.dev."}
        {mode === "opening" && "Loading the 3D map. You can keep changing the lot and comparing designs."}
        {mode === "failed" && "3D unavailable. The local plan and all three comparisons still work. Check WebGL or your connection before retrying."}
        {mode === "ready" && (building ? "Building · " + building + ". The lot stays selected." : "Select a numbered pin to change lots. Building picks give context only.")}
        {online && partial && " Some map detail is missing."}
      </p>
    </section>
  );
}
