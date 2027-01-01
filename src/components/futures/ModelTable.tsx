import { memo, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Home, Pause, Play, RotateCcw, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion";
import type { FuturePlan, Stress } from "@/lib/futures/model";
import { placePlan } from "@/lib/futures/placement";
import type { FuturesScene } from "@/lib/futures/types";
import type { CityTable } from "./table/cityTable";

type Status = "loading" | "ready" | "failed" | "lost";

interface Props {
  scene: FuturesScene | null;
  /** The drawing's data could not be loaded. */
  missing: boolean;
  plan: FuturePlan;
  stress: Stress;
  /** What is on the table, in words. */
  description: string;
}

/** The 3D table. Everything it shows is also in the comparison, in words and numbers. */
export const ModelTable = memo(function ModelTable({ scene, missing, plan, stress, description }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const table = useRef<CityTable | null>(null);
  const still = usePrefersReducedMotion();
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);
  const [paused, setPaused] = useState(false);
  const placed = useMemo(() => (scene ? placePlan(scene, plan) : null), [scene, plan]);

  useEffect(() => {
    if (!scene || !canvas.current) return;
    let gone = false;
    setStatus("loading");
    import("./table/cityTable")
      .then(({ CityTable: Table }) => {
        if (gone || !canvas.current) return;
        const light = window.innerWidth < 820 || window.matchMedia("(pointer: coarse)").matches;
        table.current = new Table(canvas.current, scene, { still, light, onLost: () => setStatus("lost") });
        setStatus("ready");
      })
      .catch(() => {
        if (!gone) setStatus("failed");
      });
    return () => {
      gone = true;
      table.current?.dispose();
      table.current = null;
    };
  }, [scene, still, attempt]);

  useEffect(() => {
    if (status === "ready" && placed) table.current?.show(placed, plan, stress);
  }, [status, placed, plan, stress]);

  useEffect(() => {
    if (status === "ready") table.current?.setPaused(paused || still);
  }, [status, paused, still]);

  const ready = status === "ready";
  const control = (label: string, icon: JSX.Element, act: (t: CityTable) => void) => (
    <button type="button" aria-label={label} title={label} disabled={!ready} onClick={() => table.current && act(table.current)}>
      {icon}
    </button>
  );

  return (
    <div className="fl-table" data-status={missing ? "missing" : status}>
      <div className="fl-scene">
        {/* A lost drawing surface cannot be reused, so each attempt gets a new one. */}
        <canvas key={attempt} ref={canvas} role="img" aria-label={`Model of the neighborhood on a round table. ${description}`} data-ready={ready} />
        {!ready && (
          <div className="fl-table-note" role="status">
            {missing ? (
              <p>The model’s shapes did not load. The comparison below still works.</p>
            ) : status === "failed" ? (
              <p>This browser cannot draw the model. Everything it shows is in the comparison below.</p>
            ) : status === "lost" ? (
              <>
                <p>The browser stopped drawing the model.</p>
                <button type="button" className="fl-button" onClick={() => setAttempt((n) => n + 1)}>Draw it again</button>
              </>
            ) : (
              <p>Setting the table</p>
            )}
          </div>
        )}
      </div>
      <div className="fl-view" role="group" aria-label="Move around the model">
        {control("Turn left", <RotateCw aria-hidden />, (t) => t.turnBy(-Math.PI / 8))}
        {control("Turn right", <RotateCcw aria-hidden />, (t) => t.turnBy(Math.PI / 8))}
        {control("Look from higher", <ChevronUp aria-hidden />, (t) => t.tiltBy(0.2))}
        {control("Look from lower", <ChevronDown aria-hidden />, (t) => t.tiltBy(-0.2))}
        {control("Closer", <ZoomIn aria-hidden />, (t) => t.zoomBy(0.8))}
        {control("Farther", <ZoomOut aria-hidden />, (t) => t.zoomBy(1.25))}
        {control("Back to the first view", <Home aria-hidden />, (t) => t.home())}
        {!still && (
          <button type="button" aria-pressed={paused} aria-label="Hold the water still" title={paused ? "Let the water move" : "Hold the water still"} disabled={!ready} onClick={() => setPaused((p) => !p)}>
            {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
          </button>
        )}
      </div>
    </div>
  );
});
