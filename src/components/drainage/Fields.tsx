import { useId, type ReactNode } from "react";

/** Keep raw text on screen while an entry is incomplete. The calculation must
 * never snap to a default or the previous value after a failed parse. */
export function Field({
  label,
  value,
  change,
  unit,
  error,
  type = "decimal",
  max,
  hint,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  unit?: string;
  error?: string;
  type?: "decimal" | "text" | "date" | "textarea";
  max?: number;
  hint?: ReactNode;
}) {
  const id = useId();
  const props = {
    id,
    value,
    autoComplete: "off",
    "aria-invalid": !!error,
    "aria-describedby": error || hint || unit ? id + "-help" : undefined,
    maxLength: max ?? (type === "textarea" ? 400 : type === "text" ? 160 : 24),
  };
  return (
    <div className="dr-field">
      <label htmlFor={id}>{label}</label>
      <div>
        {type === "textarea" ? (
          <textarea {...props} rows={3} onChange={(e) => change(e.target.value)} />
        ) : (
          <input
            {...props}
            type={type === "date" ? "date" : "text"}
            inputMode={type === "decimal" ? "decimal" : undefined}
            onChange={(e) => change(e.target.value)}
          />
        )}
        {unit && <span aria-hidden="true">{unit}</span>}
      </div>
      <div id={id + "-help"}>
        {unit && <span className="sr-only">{unit} </span>}
        {error ? <small className="dr-warning">{error}</small> : hint && <small>{hint}</small>}
      </div>
    </div>
  );
}

export function Confirm({ label, checked, change }: { label: string; checked: boolean; change: (v: boolean) => void }) {
  return (
    <label className="dr-check">
      <input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} />
      {label}
    </label>
  );
}

export function Select<T extends string>({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: T;
  options: [T, string][];
  change: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="dr-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => change(e.target.value as T)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Metric({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="dr-metric">
      <dt>{label}</dt>
      <dd>
        {value}
        {note && <small>{note}</small>}
      </dd>
    </div>
  );
}
