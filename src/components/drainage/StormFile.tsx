import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { download } from "@/lib/drainage/record";
import { MAX_STORM_BYTES, parseStorm, STORM_TEMPLATE, type LocalStorm, type Observations } from "@/lib/drainage/storm";
import { num } from "./display";

export function StormFile({ change, disabled }: { change: (storm: LocalStorm) => void; disabled: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const reading = useRef<File | null>(null);
  useEffect(
    () => () => {
      reading.current = null;
    },
    []
  );
  const load = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!selected) return;
    reading.current = selected;
    setBusy(true);
    setNotice("");
    try {
      if (selected.size > MAX_STORM_BYTES) throw new Error("Choose a storm CSV under 64 KB.");
      const storm = parseStorm(await selected.text(), selected.name);
      if (reading.current === selected) change(storm);
    } catch (error) {
      if (reading.current === selected) setNotice(error instanceof Error ? error.message : "Unable to open the storm.");
    } finally {
      if (reading.current === selected) setBusy(false);
    }
  };
  return (
    <details className="dr-section">
      <summary>Use a local storm CSV</summary>
      <p>
        For design storms or recorded rain, enter the end minute and the inches that fell since the preceding row. Begin at minute 0 with the first
        interval ending at minute 1 or later.
      </p>
      <p>Optionally add the water depth at that minute, in inches above this low point. Leave missing depths blank. Rain is required in every row.</p>
      <button type="button" className="dr-quiet" onClick={() => download(STORM_TEMPLATE, "storm-template.csv", "text/csv;charset=utf-8")}>
        Download storm template
      </button>
      <input type="file" ref={file} hidden accept=".csv,text/csv" aria-label="Choose a storm CSV" onChange={(event) => void load(event)} />
      <button className="dr-btn" type="button" disabled={disabled || busy} onClick={() => file.current?.click()}>
        {busy ? "Reading…" : "Open storm CSV"}
      </button>
      <p>Read locally. The study includes the rain and any readings. The file name also prints.</p>
      {notice && (
        <p className="dr-warning" role="alert">
          {notice} Your existing storm is unchanged.
        </p>
      )}
    </details>
  );
}

export function ReadingComparison({ readings }: { readings: Observations }) {
  const { samples, count, meanAbsolute, meanError } = readings;
  if (!samples.length) return null;
  return (
    <p className="dr-comparison">
      <strong>Reported depth comparison.</strong>{" "}
      {count > 0 && (
        <>
          {count} of {samples.length} readings used. Mean absolute error {num(meanAbsolute!, 3)} in. Model{" "}
          {meanError! === 0 ? "matched the mean" : num(Math.abs(meanError!), 3) + " in " + (meanError! > 0 ? "high" : "low") + " on average"}.{" "}
        </>
      )}
      {count < samples.length && <>Readings from the first observed or modeled spill onward are excluded. </>}
      Compare only when the actual layout, low point and initial conditions match this run.
    </p>
  );
}
