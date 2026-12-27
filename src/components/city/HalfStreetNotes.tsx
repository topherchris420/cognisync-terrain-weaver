import { useEffect, useRef, useState } from "react";
import { halfStreetLot } from "@/lib/city/halfStreet";

const prompts = [
  { key: "access", label: "Access and boundary", hint: "Confirm access permission first. Record the boundary plan, survey datum and accessible routes." },
  { key: "drainage", label: "Low points and drainage", hint: "Reference surveyed low points, curb and door elevations, inlet and outlet levels and any outside inflows." },
  { key: "ground", label: "Ground conditions", hint: "Cite professional records for soil tests at the proposed depth, groundwater, bedrock and contamination." },
  { key: "review", label: "Agency and flood review", hint: "Log the flood map date, DOEE review, DC Water capacity and backwater checks, and open questions." },
] as const;
const binding = {
  format: "mannahatta-half-street-notes/v1",
  site: "osm-way:" + halfStreetLot.stop.id,
  outline: halfStreetLot.site.contentHash,
};
const empty = { date: "", access: "", drainage: "", ground: "", review: "" };
const limit = 400;

function parseNotes(raw: string): typeof empty {
  const data = JSON.parse(raw);
  const validDate = (date: string) => date === "" || (
    /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date).toISOString().slice(0, 10) === date
  );
  if (
    !data || typeof data !== "object" || Array.isArray(data) ||
    Object.keys(data).length !== Object.keys({ ...binding, ...empty }).length ||
    !Object.entries(binding).every(([key, value]) => data[key] === value) ||
    typeof data.date !== "string" || !validDate(data.date) ||
    !prompts.every(({ key }) => typeof data[key] === "string" && data[key].length <= limit && !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(data[key].replace(/[\n\t]/g, "")))
  ) throw new Error("Invalid Half Street notes");
  const { date, access, drainage, ground, review } = data;
  return { date, access, drainage, ground, review };
}

export function HalfStreetNotes() {
  const [notes, setNotes] = useState(empty);
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState(false);
  const reader = useRef<FileReader | null>(null);
  useEffect(() => () => {
    if (reader.current) {
      reader.current.onloadend = null;
      reader.current.abort();
    }
  }, []);

  function edit(key: keyof typeof empty, value: string) {
    setNotes((old) => ({ ...old, [key]: value }));
    setMessage("");
  }

  function download() {
    try {
      const json = JSON.stringify({ ...binding, ...notes }, null, 2);
      parseNotes(json);
      const link = document.createElement("a");
      link.download = "half-street-notes.json";
      link.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      link.click();
      setMessage("Download requested. Check the file before leaving this page.");
    } catch {
      setMessage("Could not download. Check the date and remove invisible control characters. Your notes remain here.");
    }
  }

  function restore(file: File) {
    if (reader.current) return;
    if (!/\.json$/i.test(file.name) || (file.type && file.type !== "application/json") || file.size > 16384) {
      setMessage("Choose a Half Street JSON file up to 16 KiB. Your notes are unchanged.");
      return;
    }
    const read = new FileReader();
    reader.current = read;
    setReading(true);
    setMessage("Reading locally…");
    const finish = (message: string) => {
      reader.current = null;
      setReading(false);
      setMessage(message);
    };
    const failed = "Could not read notes for this version of the Half Street outline. Your notes are unchanged.";
    read.onloadend = () => {
      try {
        if (read.error || !read.result) return finish(failed);
        const next = parseNotes(new TextDecoder("utf-8", { fatal: true }).decode(read.result as ArrayBuffer));
        if (Object.values(notes).some(Boolean) && !window.confirm("Replace the current date and notes with the file? Any unsaved entries will be lost.")) {
          return finish("Restore canceled. Your notes are unchanged.");
        }
        setNotes(next);
        finish("Showing the file’s entries. Check each reference against the original record.");
      } catch {
        finish(failed);
      }
    };
    try {
      read.readAsArrayBuffer(file);
    } catch {
      finish(failed);
    }
  }

  return (
    <section className="hs-notes" aria-labelledby="hs-notes-title">
      <h2 id="hs-notes-title">Half Street SW site visit</h2>
      <p>Between L and M Streets, Washington, DC · Square 0649, record lot 0049, tax lot 0804. Confirm boundaries before work. Notes cannot verify conditions or change the model.</p>
      <p className="hs-screen">Entries stay in this tab until you leave or reload. Download a private copy to keep them. The printout includes your entries.</p>
      <div className="hs-notes-date">
        <label htmlFor="hs-date">Visit date</label>
        <input id="hs-date" className="hs-screen" type="date" max="9999-12-31" autoComplete="off" disabled={reading} value={notes.date} onChange={(event) => edit("date", event.target.value)} />
        <span className="hs-print">{notes.date || "________________"}</span>
      </div>
      <div className="hs-notes-grid">
        {prompts.map(({ key, label, hint }) => (
          <div className="hs-note" key={key}>
            <label htmlFor={"hs-" + key}>{label}</label>
            <p id={"hs-hint-" + key}>{hint}</p>
            <textarea id={"hs-" + key} className="hs-screen" aria-describedby={"hs-hint-" + key} autoComplete="off" spellCheck={false} rows={3}
              disabled={reading} maxLength={limit} value={notes[key]} onChange={(event) => edit(key, event.target.value)} />
            <div className="hs-print" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{notes[key]}</div>
          </div>
        ))}
      </div>
      <div className="hs-notes-actions hs-screen">
        <button type="button" disabled={reading} onClick={download}>Download notes (.json)</button>
        <label htmlFor="hs-restore">Restore notes from a file</label>
        <input id="hs-restore" type="file" disabled={reading} accept=".json,application/json" onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) restore(file);
        }} />
      </div>
      <p className="hs-screen" role="status">{message}</p>
    </section>
  );
}
