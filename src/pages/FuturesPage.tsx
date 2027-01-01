import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { Changes } from "@/components/futures/Changes";
import { Compare, type Lane } from "@/components/futures/Compare";
import { Fold } from "@/components/futures/Fold";
import { FuturesFilm } from "@/components/futures/FuturesFilm";
import { Ledger } from "@/components/futures/Ledger";
import { ModelTable } from "@/components/futures/ModelTable";
import { PatternBench } from "@/components/futures/PatternBench";
import { PlanPanel } from "@/components/futures/PlanPanel";
import { ReviewRoom } from "@/components/futures/ReviewRoom";
import { SourceNotes } from "@/components/futures/sources";
import { TestControls } from "@/components/futures/TestControls";
import { useHashTarget } from "@/components/futures/use-hash-target";
import { SiteFooter } from "@/components/SiteFooter";
import { useLabSession } from "@/hooks/use-lab-session";
import { usePageTitle } from "@/hooks/use-page-title";
import { EVIDENCE_META } from "@/lib/evidence/status";
import { DECISION_OWNER, DECISIONS } from "@/lib/futures/decisions";
import { claimsFor, NOT_MODELED } from "@/lib/futures/evidence";
import { questionsFor } from "@/lib/futures/hypotheses";
import { planFor, writeView, type Choice } from "@/lib/futures/link";
import { evaluate, FUTURES, RAIN_TESTS, SEA_TESTS, type Stress } from "@/lib/futures/model";
import type { PatternsFile } from "@/lib/futures/patterns";
import type { FuturesBaseline, FuturesScene } from "@/lib/futures/types";
import { waterSentence } from "@/lib/futures/wording";
import { SITE } from "@/lib/site";
import "@/styles/futures.css";

type Load<T> = { status: "loading" } | { status: "error" } | { status: "ready"; data: T };

const VERSIONS: Record<string, string> = { baseline: "futures/1", scene: "futures-scene/1", patterns: "futures-patterns/1" };

function useRecord<T>(name: "baseline" | "scene" | "patterns", attempt: number): Load<T> {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  const have = useRef(false);
  useEffect(() => {
    // Trying again fetches only what is missing.
    if (have.current) return;
    const abort = new AbortController();
    setState({ status: "loading" });
    fetch(`/data/futures/${name}.json`, { signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const data = (await response.json()) as T & { schemaVersion: string };
        if (data.schemaVersion !== VERSIONS[name]) throw new Error("unexpected version");
        if (abort.signal.aborted) return;
        have.current = true;
        setState({ status: "ready", data });
      })
      .catch(() => {
        if (!abort.signal.aborted) setState({ status: "error" });
      });
    return () => abort.abort();
  }, [name, attempt]);
  return state;
}

const CHOICES: Array<{ id: Choice; name: string }> = [{ id: "today", name: "Today" }, ...FUTURES.map(({ id, name }) => ({ id, name }))];

const FOLDS = ["evidence", "patterns", "review", "decisions"] as const;
type FoldId = (typeof FOLDS)[number];
/** The folded section a link leads into. The statements are all in the evidence. */
const foldOf = (id: string): FoldId | undefined => (id.startsWith("claim-") ? "evidence" : FOLDS.find((fold) => fold === id));

const openDecisions = DECISIONS.filter((d) => d.status === "open").length;

function Lab({ baseline, scene, patterns, retry }: { baseline: FuturesBaseline; scene: Load<FuturesScene>; patterns: Load<PatternsFile>; retry: () => void }) {
  const [session, dispatch] = useLabSession(baseline);
  const setStress = useCallback((stress: Stress) => dispatch({ type: "stress", stress }), [dispatch]);
  const [making, setMaking] = useState(false);
  const closePlan = useCallback(() => {
    setMaking(false);
    document.getElementById("make-your-own")?.focus({ preventScroll: true });
  }, []);

  const { choice, yours, stress } = session.view;
  const plan = useMemo(() => planFor(choice, yours, baseline), [choice, yours, baseline]);
  // The controls answer at once. The drawing and the full comparison catch up when there is time.
  const drawn = useDeferredValue(session.view);
  const drawnPlan = useMemo(() => planFor(drawn.choice, drawn.yours, baseline), [drawn.choice, drawn.yours, baseline]);
  const lanes: Lane[] = useMemo(
    () => [...FUTURES.map((f) => ({ id: f.id, name: f.name, plan: f.plan(baseline) })), ...(drawn.yours ? [{ id: "yours" as const, name: "Yours", plan: drawn.yours }] : [])],
    [baseline, drawn.yours],
  );
  const record = patterns.status === "ready" ? patterns.data : undefined;
  const claims = useMemo(() => claimsFor(baseline, record), [baseline, record]);
  const questions = useMemo(() => questionsFor(baseline, record), [baseline, record]);
  const notes = useMemo(() => [...baseline.sources, ...(record ? [record.source] : [])], [baseline, record]);

  const indicators = useMemo(() => evaluate(baseline, plan, stress), [baseline, plan, stress]);
  const below = indicators.find((i) => i.id === "below-water")!;
  const water = waterSentence(plan, stress, below, baseline.buildings.withGround);
  const preset = FUTURES.find((f) => f.id === choice);
  const idea = preset ? `${preset.idea} ${preset.gives}` : choice === "yours" ? "The plan you made." : "The neighborhood as the public record has it, with nothing changed.";
  const chosenName = choice === "yours" ? "Yours" : (CHOICES.find((c) => c.id === choice)?.name ?? "Today");
  const seaLabel = SEA_TESTS.find((t) => t.id === stress.sea)!.label.toLowerCase().replace("sandy", "Sandy");
  const rainLabel = RAIN_TESTS.find((t) => t.inches === stress.rainIn)!.label;

  const [open, setOpen] = useState<ReadonlySet<FoldId>>(() => new Set(FOLDS.filter((fold) => fold === foldOf(window.location.hash.slice(1)))));
  const toggle = (fold: FoldId, isOpen: boolean) =>
    setOpen((now) => {
      if (now.has(fold) === isOpen) return now;
      const next = new Set(now);
      if (isOpen) next.add(fold);
      else next.delete(fold);
      return next;
    });
  const fold = (id: FoldId) => ({ id, open: open.has(id), onToggle: (isOpen: boolean) => toggle(id, isOpen) });

  // A link into the page opens whatever it points at, and the records it points at show themselves.
  useHashTarget((id) => {
    const inside = foldOf(id);
    if (inside) toggle(inside, true);
    if (id.startsWith("claim-")) return; // The evidence finds its own statement.
    window.setTimeout(() => {
      const target = document.getElementById(id);
      if (target instanceof HTMLDetailsElement) {
        target.open = true;
        target.querySelector("summary")?.focus();
      }
      target?.scrollIntoView?.({ block: "start" });
    }, 0);
  });

  const openPlan = () => {
    if (making) return closePlan();
    setMaking(true);
    // Where the page is one column, bring the sliders up under the model.
    if (window.matchMedia?.("(max-width: 1199px)").matches) window.setTimeout(() => document.getElementById("plan-panel")?.scrollIntoView?.({ block: "start" }), 0);
  };

  return (
    <SourceNotes notes={notes}>
      <section id="table" className="fl-stage" aria-labelledby="lab-title" data-making={making || undefined}>
        <div className="fl-title">
          <h1 id="lab-title">Four ways Lower Manhattan could go</h1>
          <p>Hold the rain and tide steady. Compare four designs for the Financial District and Battery Park City. None of this is a forecast, a plan or advice.</p>
          <FuturesFilm />
        </div>
        <ModelTable scene={scene.status === "ready" ? scene.data : null} missing={scene.status === "error"} plan={drawnPlan} stress={drawn.stress} description={`Showing ${chosenName}. ${idea} ${water}`} />
        <div className="fl-shade" aria-hidden="true" />
        <div className="fl-choose">
          <fieldset className="fl-futures">
            <legend>Put a future on the table</legend>
            <div>
              {[...CHOICES, ...(yours ? [{ id: "yours" as const, name: "Yours" }] : [])].map((c) => (
                <label key={c.id}>
                  <input type="radio" name="future" value={c.id} checked={choice === c.id} onChange={() => dispatch({ type: "choose", choice: c.id })} />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button id="make-your-own" type="button" className="fl-button fl-make" aria-expanded={making} aria-controls={making ? "plan-panel" : undefined} onClick={openPlan}>Make your own</button>
          <p className="fl-idea">{idea}</p>
        </div>
        {making && <PlanPanel baseline={baseline} session={session} plan={plan} name={chosenName} indicators={indicators} dispatch={dispatch} onClose={closePlan} />}
        <div className="fl-side">
          <Changes name={chosenName} today={choice === "today"} indicators={indicators} query={writeView(session.view).toString()} />
        </div>
        <TestControls id="stage" stress={stress} onChange={setStress} />
        <p className="fl-water" role="status">{water}</p>
        <ul className="fl-legend" aria-label="What the colors mean">
          <li><i className="fl-key-gold" />On record today</li>
          <li><i className="fl-key-violet" />Changed in this future</li>
          <li><i className="fl-key-cyan" />Water, by the model’s rule</li>
          <li><i className="fl-key-hatch" />Water only at the high end</li>
          <li><i className="fl-key-pin" />Step-free station</li>
          <li><i className="fl-key-pin fl-key-pin-steps" />Station with steps</li>
        </ul>
      </section>

      <p className="fl-honest">
        The violet streets, roofs and stations are examples picked by a shuffle to match each share. They are not proposals for those places. Roofs painted white are drawn white. Lit windows mark office buildings and go dark where a future retrofits them. The gate is drawn five times its height so it can be seen.
      </p>

      <nav className="fl-jump" aria-label="On this page">
        <a href="#compare">Compare</a>
        <a href="#evidence">Evidence</a>
        <a href="#patterns">Patterns</a>
        <a href="#review">Review</a>
        <a href="#decisions">Decisions</a>
        <a href="#check">Limits and sources</a>
      </nav>

      <section id="compare" className="fl-section" aria-labelledby="compare-title">
        <header>
          <h2 id="compare-title">Side by side</h2>
          <p>Every future faces the same test: {seaLabel}, with {rainLabel} of rain. There is no total and no winner, because adding these up would mean deciding for you what matters.</p>
        </header>
        <div className="fl-weather">
          <TestControls id="compare" stress={stress} onChange={setStress} />
          <p><a href="#table">Back to the model and the sliders</a></p>
        </div>
        <ul className="fl-legend" aria-label="How to read the bars">
          <li><i className="fl-key-tick" />Today</li>
          <li><i className="fl-key-range" />From the low end to the high end</li>
          <li><i className="fl-key-dot" />One number, no range</li>
          <li><i className="fl-key-open" />If the gates fail</li>
        </ul>
        <Compare baseline={baseline} lanes={lanes} choice={drawn.choice} stress={drawn.stress} claims={claims} />
      </section>

      <Fold {...fold("evidence")} title="What the numbers rest on" line={`${claims.length} statements, each supported, unresolved or contradicted by what was found.`}>
        <p className="fl-lede">Each number above leans on one of these statements. Open one to see what supports it, what goes against it and what was assumed. The notes were written with AI assistance from the linked sources and wait for {DECISION_OWNER}’s review.</p>
        <Ledger claims={claims} />
      </Fold>

      <Fold {...fold("patterns")} className="fl-dark" title="Turn the dial, look for a rhythm" line="Daily records of flooding complaints, rain and tide, to fold until a real cycle shows. They change no number above.">
        <p className="fl-lede">Each grain is one day. Fold the days over and over at the right length and a real rhythm shows as six matching petals. At the wrong length there is only sand.</p>
        {record ? <PatternBench file={record} /> : patterns.status === "error" ? <Missing what="The daily records" retry={retry} /> : <p role="status">Loading the daily records</p>}
      </Fold>

      <Fold {...fold("review")} className="fl-paper" title="Weigh the explanations yourself" line={`${questions.length} questions with more than one possible answer, for you to judge.`}>
        <p className="fl-lede">No AI runs here. Read each finding, mark what it says about each answer, and see which findings tell the answers apart.</p>
        {/* Without the daily records some findings are absent, and saved readings of them could not be opened. */}
        {record ? (
          <ReviewRoom questions={questions} baselineHash={baseline.hash} />
        ) : patterns.status === "error" ? (
          <Missing what="Some of the findings" retry={retry} />
        ) : (
          <p role="status">Loading the findings</p>
        )}
      </Fold>

      <Fold {...fold("decisions")} title={`For ${DECISION_OWNER} to decide`} line={`${openDecisions} of ${DECISIONS.length} questions about this lab are still open.`}>
        <p className="fl-lede">Nothing on this page settles these. Each stays open until {DECISION_OWNER} closes it in the project’s files, with a date and a reason.</p>
        <ul className="fl-decisions">
          {DECISIONS.map((d) => (
            <li key={d.id}>
              <h3>{d.question}</h3>
              <p><strong>{d.status === "open" ? "Open." : `Decided: ${d.status}, ${d.decidedOn}.`}</strong> {d.status === "open" ? d.until : d.note}</p>
            </li>
          ))}
        </ul>
      </Fold>

      <section id="check" className="fl-section" aria-labelledby="check-title">
        <header>
          <h2 id="check-title">What this lab cannot see</h2>
          <p>A future could look good above and still be wrong for reasons that are not in it.</p>
        </header>
        <ul className="fl-unseen">{NOT_MODELED.map((item) => <li key={item}>{item}</li>)}</ul>

        <h3>Where the records come from</h3>
        <p className="fl-lede">All of it is public. Records about single properties, ramps and sidewalks were added up before they were saved, and no complaint, address or owner is kept.</p>
        <div className="fl-records">
          {notes.map((n) => (
            <details key={n.id} id={`source-${n.id}`}>
              <summary>{n.title} <span>{n.provider}</span></summary>
              <p>{n.method}</p>
              <ul>{n.caveats.map((c) => <li key={c}>{c}</li>)}</ul>
              <p>
                {EVIDENCE_META[n.evidence].label}. {EVIDENCE_META[n.evidence].means} Retrieved {n.retrieved}{n.records !== null && <>, {n.records.toLocaleString("en-US")} records read</>}. <a href={n.url}>Open the source</a>
              </p>
            </details>
          ))}
        </div>

        <h3>Check it yourself</h3>
        <p className="fl-lede">
          The page reads three files: <a href="/data/futures/baseline.json">the totals</a>, <a href="/data/futures/scene.json">the shapes</a> and <a href="/data/futures/patterns.json">the daily records</a>. With <a href={SITE.repoUrl}>the source code</a>, one command rebuilds them from the frozen records and stops if a single character differs:
        </p>
        <pre tabIndex={0}><code>npm run futures:check</code></pre>
        <p className="fl-hash">Totals fingerprint: {baseline.hash.replace("sha256:", "").slice(0, 16)}</p>
      </section>
    </SourceNotes>
  );
}

function Missing({ what, retry }: { what: string; retry: () => void }) {
  return (
    <div className="fl-missing" role="alert">
      <p>{what} did not load. Check your connection, then try again.</p>
      <button type="button" className="fl-button" onClick={retry}>Try again</button>
    </div>
  );
}

export default function FuturesPage() {
  usePageTitle("Futures lab");
  const [attempt, setAttempt] = useState(0);
  const baseline = useRecord<FuturesBaseline>("baseline", attempt);
  const scene = useRecord<FuturesScene>("scene", attempt);
  const patterns = useRecord<PatternsFile>("patterns", attempt);
  const retry = () => setAttempt((n) => n + 1);

  return (
    <div className="futures-lab">
      <AppNav />
      <main id="main" tabIndex={-1}>
        {baseline.status === "ready" ? (
          <Lab baseline={baseline.data} scene={scene} patterns={patterns} retry={retry} />
        ) : (
          <div className="fl-wait">
            <h1>Four ways Lower Manhattan could go</h1>
            {baseline.status === "error" ? <Missing what="The neighborhood’s records" retry={retry} /> : <p role="status">Loading the neighborhood’s records</p>}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
