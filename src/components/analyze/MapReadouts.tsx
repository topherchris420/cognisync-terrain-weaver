import { X } from "lucide-react";
import { useSensorOptics } from "@/lib/sensor-optics-context";
import { latLngToMaidenhead } from "@/lib/sensor-optics";
import { classifyFloodRisk, riskLabel } from "@/lib/absorption";

interface MapReadoutsProps {
  lat: number;
  lng: number;
  zoom: number;
  areaKm2?: number;
  /** Absent until a place has been scanned. */
  score?: number;
}

/** Where the map is pointing. The cross marks the coordinates listed. */
export function MapReadouts({ lat, lng, zoom, areaKm2, score }: MapReadoutsProps) {
  const { hudOpen, setHudOpen } = useSensorOptics();
  if (!hudOpen) return null;
  return (
    <>
      <span className="map-aim" aria-hidden="true" />
      <section className="map-readouts" aria-label="Map readouts">
        <header>
          <h2>Readouts</h2>
          <button type="button" onClick={() => setHudOpen(false)} aria-label="Close readouts"><X size={16} aria-hidden="true" /></button>
        </header>
        <dl>
          <dt>Latitude</dt><dd>{lat.toFixed(5)}°</dd>
          <dt>Longitude</dt><dd>{lng.toFixed(5)}°</dd>
          <dt>Grid square</dt><dd>{latLngToMaidenhead(lat, lng)}</dd>
          <dt>Zoom</dt><dd>{zoom.toFixed(1)}</dd>
          {areaKm2 != null && <><dt>Area in frame</dt><dd>{areaKm2.toFixed(2)} km²</dd></>}
          <dt>Absorption score</dt><dd>{score == null ? "Not scanned" : `${score.toFixed(1)} of 100`}</dd>
          {score != null && <><dt>Runoff</dt><dd>{riskLabel(classifyFloodRisk(score))}</dd></>}
        </dl>
      </section>
    </>
  );
}
