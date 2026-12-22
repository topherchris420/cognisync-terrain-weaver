import type { ReactNode } from "react";
import type { FixtureState } from "./useDemo";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AppNav } from "@/components/AppNav";
import { SiteFooter } from "@/components/SiteFooter";
import { DEMO_EVIDENCE, DEMO_VALIDATION, type DemoEvidenceKind } from "@/lib/agri/evidence";
import { VALIDATION_META } from "@/lib/evidence/status";
import type { FixtureProvenance } from "@/lib/agri/fixtures";
import "@/styles/atlas.css";
import "@/styles/demos.css";

/** A small shape + label that says what kind of number sits next to it. */
export function Evidence({ kind, children }: { kind: DemoEvidenceKind; children?: ReactNode }) {
  const meta = DEMO_EVIDENCE[kind];
  return (
    <span className="demo-evidence" data-kind={kind} title={meta.means}>
      <span className="demo-evidence-mark" aria-hidden="true" />
      <span>{children ?? meta.label}</span>
    </span>
  );
}

export function EvidenceKey({ kinds }: { kinds: DemoEvidenceKind[] }) {
  return (
    <dl className="demo-key">
      {kinds.map((k) => (
        <div key={k}>
          <dt>
            <Evidence kind={k} />
          </dt>
          <dd>{DEMO_EVIDENCE[k].means}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CaseShell({
  title,
  lede,
  place,
  plate,
  children,
}: {
  title: string;
  lede: ReactNode;
  place: string;
  plate: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="atlas-app demo-page">
      <AppNav />
      <main id="main" className="demo-case">
        <div className="demo-case-head">
          <Link to="/demos" className="demo-back">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            All examples
          </Link>
          <p className="demo-place">{place}</p>
          <h1>{title}</h1>
          <div className="demo-lede">{lede}</div>
          <p className="demo-status">
            <span className="demo-status-flag">Demonstration</span>
            <span>
              {VALIDATION_META[DEMO_VALIDATION].label}: {VALIDATION_META[DEMO_VALIDATION].means} Use it to decide what to look at next, not as a finding.
            </span>
          </p>
        </div>
        <div className="demo-case-body">
          <div className="demo-plate-col">{plate}</div>
          <div className="demo-book">{children}</div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

/** One of the three steps every case follows. */
export function Step({ n, name, children }: { n: 1 | 2 | 3; name: "Understand" | "Transform" | "Compare"; children: ReactNode }) {
  return (
    <section className="demo-step" aria-labelledby={`step-${n}`}>
      <h2 id={`step-${n}`} className="demo-step-name">
        <span className="demo-step-n" aria-hidden="true">
          {n}
        </span>
        {name}
      </h2>
      {children}
    </section>
  );
}

/** One of the five questions every case answers. */
export function Question({ ask, children }: { ask: string; children: ReactNode }) {
  return (
    <div className="demo-question">
      <h3>{ask}</h3>
      {children}
    </div>
  );
}

export function Figure({ label, value, detail, kind }: { label: string; value: ReactNode; detail?: ReactNode; kind: DemoEvidenceKind }) {
  return (
    <div className="demo-figure">
      <dt>{label}</dt>
      <dd>
        <span className="demo-figure-value">{value}</span>
        {detail && <span className="demo-figure-detail">{detail}</span>}
        <Evidence kind={kind} />
      </dd>
    </div>
  );
}

export function Sources({ provenance, extra }: { provenance?: FixtureProvenance; extra?: ReactNode }) {
  return (
    <details className="demo-sources">
      <summary>Sources, methods and limits</summary>
      {extra}
      {provenance && (
        <>
          <h4>Data</h4>
          <ul>
            {provenance.sources.map((s) => (
              <li key={s.name}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.name}
                </a>
                . {s.attribution}. Licence: {s.license}.
              </li>
            ))}
          </ul>
          <h4>How the data were prepared</h4>
          <ul>
            {provenance.method.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <h4>What the data cannot tell you</h4>
          <ul>
            {provenance.caveats.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p className="demo-hash">
            Frozen {provenance.retrievedAt.slice(0, 10)} by <code>{provenance.generator}</code>, content hash <code>{provenance.contentHash.slice(0, 12)}</code>.
          </p>
        </>
      )}
    </details>
  );
}

export function FixtureMessage({ state }: { state: FixtureState<unknown> }) {
  if (state.status === "loading") return <p className="demo-loading">Loading the frozen site data…</p>;
  if (state.status === "error")
    return (
      <p className="demo-loading" role="alert">
        The site data did not load ({state.message}). Reload the page to try again.
      </p>
    );
  return null;
}

/** A labelled range input with its value printed beside the label. */
export function Slider({
  id,
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
  hint,
  valueText,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  hint?: string;
  /** What a screen reader says as the value changes, when the bare value is not enough. */
  valueText?: string;
}) {
  return (
    <div className="demo-slider">
      <label htmlFor={id}>
        <span>{label}</span>
        <output htmlFor={id}>{format(value)}</output>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-describedby={hint ? `${id}-hint` : undefined} aria-valuetext={valueText} />
      {hint && (
        <p id={`${id}-hint`} className="demo-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

/** A segmented single choice built on radio inputs, so it is keyboard and screen-reader native. */
export function Choice<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: Array<{ id: T; label: string; detail?: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="demo-choice">
      <legend>{legend}</legend>
      <div>
        {options.map((o) => (
          <label key={o.id} data-checked={o.id === value || undefined}>
            <input type="radio" name={name} value={o.id} checked={o.id === value} onChange={() => onChange(o.id)} />
            <span className="demo-choice-label">{o.label}</span>
            {o.detail && <span className="demo-choice-detail">{o.detail}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
