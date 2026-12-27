import { useEffect, useRef, useState } from "react";
import { CloudRain, RefreshCw } from "lucide-react";
import { middleOf } from "@/lib/agri/siteBrief";
import { LIMITS, LABEL, CELLS, type Design, type Inputs, type Key, type Pattern } from "@/lib/drainage/design";
import { lowPoint } from "@/lib/drainage/pool";
import { fetchWeather, NWS, outOfDate, type Weather } from "@/lib/drainage/forecast";
import type { Draft } from "@/lib/drainage/record";
import type { Project } from "@/lib/drainage/project";
import type { LocalStorm } from "@/lib/drainage/storm";
import { area, instant, volume } from "./display";
import { Field, Select } from "./Fields";
import { StormFile } from "./StormFile";

export interface ControlsProps {
  draft: Draft;
  project: Project;
  design: Design | null;
  errors: Partial<Record<Key | "site", string>>;
  edit: (patch: Partial<Inputs>) => void;
}

function fields({ draft, errors, edit }: ControlsProps, keys: Key[]) {
  return (
    <div className="dr-pairs">
      {keys.map((k) => (
        <Field key={k} label={LIMITS[k][0]} value={draft.inputs[k]} unit={LIMITS[k][1]} change={(v) => edit({ [k]: v })} error={errors[k]} />
      ))}
    </div>
  );
}

function PoolFields(props: ControlsProps) {
  const basin = props.design && lowPoint(props.design, props.project.areaFt2);
  return (
    <>
      <h3>Low point on the asphalt</h3>
      {fields(props, ["poolPct", "poolBasePct", "alertIn", "crestIn", "standingIn"])}
      <p>
        Enter the ponding area at spill as a share of the lot. Measure heights from the low point. Use 100% bottom area for vertical sides or a
        smaller share if the pool widens as it fills.
      </p>
      {basin && (
        <p>
          From {area(basin.bottomArea)} at the bottom to {area(basin.fullArea)} at spill. The pool holds {volume(basin.threshold)} at the concern line
          and {volume(basin.crest)} at spill.
        </p>
      )}
    </>
  );
}

function Forecast({
  project,
  weather,
  change,
  invalid,
}: {
  invalid: boolean;
  project: Project;
  weather: Weather | null;
  change: (w: Weather | null) => void;
}) {
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    []
  );
  useEffect(() => {
    if (invalid && request.current) {
      request.current.abort();
      request.current = null;
      setBusy(false);
    }
  }, [invalid]);
  const load = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 15000);
    setBusy(true);
    setNotice("");
    try {
      const result = await fetchWeather(middleOf(project.site.ring), controller.signal);
      if (controller === request.current && !controller.signal.aborted) change(result);
    } catch (error) {
      if (controller === request.current)
        setNotice(controller.signal.aborted ? "The NWS request timed out." : error instanceof Error ? error.message : "NWS could not be reached.");
    } finally {
      window.clearTimeout(timer);
      if (controller === request.current) setBusy(false);
    }
  };
  return (
    <div className="dr-forecast">
      <button type="button" className="dr-btn" disabled={busy || invalid} onClick={() => void load()}>
        {weather ? <RefreshCw aria-hidden size={17} /> : <CloudRain aria-hidden size={18} />}
        {busy ? "Requesting rain…" : weather ? "Refresh NWS rain" : "Use 24-hour NWS forecast"}
      </button>
      <p>Requests the lot center rounded to four decimals from the US National Weather Service. No field notes are sent.</p>
      {notice && (
        <p role="alert" className="dr-warning">
          {notice} {weather ? "Previous rain series retained." : "Your entered storm is unchanged."}
        </p>
      )}
      {weather && (
        <button
          type="button"
          className="dr-quiet"
          disabled={busy}
          onClick={() => {
            setNotice("");
            change(null);
          }}
        >
          Return to entered storm
        </button>
      )}
    </div>
  );
}

export function RainSource({ project, draft, imported, now }: { project: Project; draft: Draft; imported: boolean; now: number }) {
  const { weather } = draft;
  if (draft.localStorm)
    return (
      <p>
        Local storm · {draft.localStorm.name} · {draft.localStorm.rows.length} intervals. Each interval total is spread evenly. Source and readings
        supplied by the preparer.
      </p>
    );
  if (weather)
    return (
      <>
        <p className={imported || outOfDate(weather, now) ? "dr-warning" : ""}>
          {imported
            ? "Saved rain series · unverified replay"
            : outOfDate(weather, now)
              ? "Past forecast · replay only"
              : "NWS precipitation forecast"}
          {" · "}
          <a target="_blank" rel="noopener noreferrer" href={NWS + "/gridpoints/" + weather.grid}>
            Grid {weather.grid}
          </a>
        </p>
        <p>
          Issued {instant(weather.issued)}. Starts {instant(weather.start)}. Each published interval is spread evenly. Short bursts may be much
          stronger.
        </p>
      </>
    );
  return (
    <p>
      {imported ? "Saved storm · " : ""}
      {Number(draft.inputs.rainIn) === project.initial.rainIn ? project.source : "Depth entered by the preparer."} Timing is hypothetical.
    </p>
  );
}

export function StormControls(
  props: ControlsProps & {
    setWeather: (w: Weather | null) => void;
    setPattern: (p: Pattern) => void;
    imported: boolean;
    now: number;
    setLocalStorm: (s: LocalStorm | null) => void;
  }
) {
  const { draft, project, setWeather, setPattern, setLocalStorm } = props;
  const invalid = !!(props.errors.rainIn || props.errors.durationMin);
  return (
    <>
      <h2>Rain over the lot</h2>
      {!draft.weather && !draft.localStorm && (
        <>
          {fields(props, ["rainIn", "durationMin"])}
          <Select
            label="Rainfall pattern"
            value={draft.pattern}
            change={setPattern}
            options={[
              ["burst", "Burst in the middle"],
              ["uniform", "Steady rain"],
            ]}
          />
          {draft.pattern === "burst" && <p>Half the rain falls in the middle fifth of the storm. The rest falls evenly before and after.</p>}
        </>
      )}
      <RainSource {...props} />
      {draft.localStorm ? (
        <button className="dr-quiet" type="button" onClick={() => setLocalStorm(null)}>
          Return to entered storm
        </button>
      ) : project.site.ring.length ? (
        <Forecast project={project} weather={draft.weather} change={setWeather} invalid={invalid} />
      ) : (
        <p>Use entered rain or a local file. A weather forecast requires an outline for the grid location.</p>
      )}
      {!draft.weather && !draft.localStorm && <StormFile change={setLocalStorm} disabled={invalid} />}
      <h3>Starting conditions</h3>
      {fields(props, ["availablePct", "blockedPct"])}
      <PoolFields {...props} />
    </>
  );
}

export function DesignControls(props: ControlsProps) {
  const { project, edit } = props;
  const load = (id: keyof Project["layouts"]) => edit(Object.fromEntries(Object.entries(project.layouts[id]).map(([k, v]) => [k, String(v)])));
  return (
    <>
      <h2>Drainage design</h2>
      <div className="dr-presets" role="group" aria-label="Load treatment areas">
        <button type="button" onClick={() => load("garden")}>
          Garden only
        </button>
        <button type="button" onClick={() => load("paving")}>
          Paving only
        </button>
        <button type="button" onClick={() => load("both")}>
          Both
        </button>
      </div>
      <p>
        Every area is a share of the whole lot ({area(project.areaFt2)}). Assign asphalt to one treatment at most. Any remainder drains to the low
        point.
      </p>
      {CELLS.map((c) => (
        <div key={c}>
          <h3>{LABEL[c]}</h3>
          {fields(props, [`${c}Pct`, `${c}Runon`, `${c}Depth`, `${c}Drain`])}
        </div>
      ))}
      <p>Storage depth is the water held in surface space and pores. Use 0 ft³/s if no underdrain is confirmed.</p>
      {fields(props, ["capturePct"])}
      <p>Runoff missing a treatment goes directly to the low point. Direct rain stays on the footprint.</p>
      <h3>Shared outlet</h3>
      {fields(props, ["diameterIn", "slopePct", "roughness", "inletCfs", "blockedPct", "outfallCfs"])}
      <p>Confirm slope, roughness, inlet rating and receiving capacity. Set downstream flow to zero to test a closed outlet.</p>
      <PoolFields {...props} />
    </>
  );
}
