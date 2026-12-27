import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { measuredSite } from "@/lib/drainage/project";
import { Field } from "./Fields";

export function MeasuredLot({ current, mayLeave }: { current: string; mayLeave: () => boolean }) {
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const start = (event: FormEvent) => {
    event.preventDefault();
    const site = measuredSite(name, area);
    if (!site) {
      setError("Enter a short site label and an area from 1,000 to 435,600 ft². Use digits without commas.");
      return;
    }
    const query = new URLSearchParams({ lot: "measured", name: site.name, area: String(site.areaFt2) }).toString();
    if (query === current) {
      setError("This catchment is already open. Use Reset study to start over.");
      return;
    }
    if (mayLeave()) navigate("/drainage?" + query);
  };
  return (
    <details className="dr-measured">
      <summary>Enter a measured area</summary>
      <form onSubmit={start}>
        <p>
          Start a new study without a map. Use one paved catchment draining to a single low point. The label and area appear in the address bar. Omit
          private details.
        </p>
        <Field label="Site label" type="text" value={name} change={setName} max={60} />
        <Field label="Measured catchment area" unit="ft²" value={area} change={setArea} hint="1,000 to 435,600 ft². Enter digits without commas." />
        {error && (
          <p className="dr-warning" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="dr-btn">
          Start measured study
        </button>
      </form>
    </details>
  );
}
