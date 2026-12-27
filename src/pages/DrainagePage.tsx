import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Download, FolderOpen, Printer } from "lucide-react";
import { AppNav } from "@/components/AppNav";
import { SiteFooter } from "@/components/SiteFooter";
import { usePageTitle } from "@/hooks/use-page-title";
import { useFixture } from "@/components/demos/useDemo";
import { CodeControls, CodeResults } from "@/components/drainage/CodeReview";
import { DesignResults, FloodResults } from "@/components/drainage/HydraulicResults";
import { InfiltrationControls, InfiltrationResults } from "@/components/drainage/Infiltration";
import { DesignControls, StormControls } from "@/components/drainage/StormControls";
import { DrainageReport } from "@/components/drainage/DrainageReport";
import { ProviderSchedule } from "@/components/drainage/ProviderSchedule";
import { MeasuredLot } from "@/components/drainage/MeasuredLot";
import { useStudyChanges } from "@/components/drainage/useStudyChanges";
import { area, num } from "@/components/drainage/display";
import { PARKING_FIXTURE_URL, type ParkingData } from "@/lib/agri/fixtures";
import { flushingSite } from "@/lib/agri/parkingFieldBrief";
import { determineCode } from "@/lib/drainage/code";
import { rainfall, readDesign, type Inputs } from "@/lib/drainage/design";
import { weatherRain } from "@/lib/drainage/forecast";
import { assessInfiltration, localDay } from "@/lib/drainage/infiltration";
import { projectFromParams, type Project } from "@/lib/drainage/project";
import { download, editInputs, inspectStudy, MAX_FILE_SIZE, newDraft, saveStudy, type Draft, type SavedStudy } from "@/lib/drainage/record";
import { compare } from "@/lib/drainage/route";
import { observations, stormRain } from "@/lib/drainage/storm";
import { SITE } from "@/lib/site";
import exampleReport from "../../docs/product/half-street-drainage.pdf?url";
import exampleWorksheet from "../../docs/product/half-street-provider-worksheet.pdf?url";
import "@/styles/demos.css";
import "@/styles/drainage.css";

// Preview builds and older releases should describe the equations they run.
const build = import.meta.env.VITE_GIT_COMMIT ?? "";
const guide = SITE.repoUrl + "/blob/" + (/^[a-f0-9]{7,40}$/i.test(build) ? build : "main") + "/docs/product/drainage.md";
const views = ["Flood prediction", "Drainage design", "Code checks", "Infiltration"] as const;
type View = (typeof views)[number];

interface StudyProps {
  project: Project;
  initial?: Draft;
  switchLot: (study: SavedStudy) => void;
}

const RESTORE_NOTICE = "Local inputs restored and results recalculated. Verify all imported evidence and dates.";

function Study({ project, initial, switchLot }: StudyProps) {
  usePageTitle(project.site.name + " · Drainage study");
  const [draft, setDraft] = useState(() => initial ?? newDraft(project));
  const [lastSaved, setLastSaved] = useState(draft);
  const mayLeave = useStudyChanges(lastSaved !== draft);
  const measured = !project.site.ring.length;
  const [view, setView] = useState<View>("Flood prediction");
  const [now, setNow] = useState(Date.now);
  const [revision, setRevision] = useState(0);
  const [notice, say] = useState(initial ? RESTORE_NOTICE : "");
  const [imported, setImported] = useState(!!initial);
  const [pending, setPending] = useState<SavedStudy | null>(null);
  const [reading, setReading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const nav = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const output = useRef<HTMLElement>(null);
  const main = useRef<HTMLElement>(null);
  const print = (target: "report" | "provider") => {
    if (main.current) main.current.dataset.print = target;
    window.print();
  };
  const today = localDay(new Date(now));
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const clearPrintTarget = () => {
      if (main.current) delete main.current.dataset.print;
    };
    const interval = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    window.addEventListener("afterprint", clearPrintTarget);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("afterprint", clearPrintTarget);
    };
  }, []);
  const { design, errors } = useMemo(() => readDesign(draft.inputs, project.areaFt2), [draft.inputs, project]);
  const assessment = useMemo(() => design && assessInfiltration(design, draft.evidence, today), [design, draft.evidence, today]);
  const result = useMemo(() => determineCode(draft.code), [draft.code]);
  const data = useMemo(() => {
    if (!design || !assessment) return null;
    const rain = draft.weather
      ? weatherRain(draft.weather)
      : draft.localStorm
        ? stormRain(draft.localStorm)
        : rainfall(design.rainIn, design.durationMin, draft.pattern);
    const runs = compare(design, project.areaFt2, rain, assessment.rates);
    return { ...runs, readings: observations(draft.localStorm, runs.proposal, design.crestIn) };
  }, [design, assessment, draft.pattern, draft.weather, draft.localStorm, project]);

  const update = (changes: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...changes }));
    say("");
  };
  const edit = (patch: Partial<Inputs>) => {
    const next = editInputs(draft, patch);
    if (
      next.evidence !== draft.evidence &&
      (draft.evidence.garden.reviewed ||
        draft.evidence.paving.reviewed ||
        draft.evidence.agreement.signed ||
        draft.code.scope ||
        draft.code.authority.matches)
    )
      say("Layout changed. Confirm the field evidence, code scope and agreement again for the revised design.");
    if (patch.rainIn !== undefined) setImported(false);
    setDraft(next);
  };
  const controls = { draft, project, edit, errors, design };
  const storm = { imported, now };
  const go = (next: View) => {
    setView(next);
    const active = nav.current;
    if (active && active.getBoundingClientRect().top < 0) active.scrollIntoView({ block: "start" });
    active?.querySelectorAll("button")[views.indexOf(next)]?.focus({ preventScroll: true });
  };

  const save = () => {
    try {
      download(saveStudy(project, draft, new Date()), "mannahatta-drainage.json", "application/json");
      setLastSaved(draft);
      say("Study prepared. The file contains this location, inputs, field records and provider terms.");
    } catch {
      say("Unable to save this study. Check your entries and browser download settings.");
    }
  };
  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const saved = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!saved) return;
    setReading(true);
    setPending(null);
    setResetting(false);
    say("");
    try {
      if (saved.size > MAX_FILE_SIZE) throw new Error("Choose a drainage file under 128 KB.");
      setPending(await inspectStudy(await saved.text()));
    } catch (err) {
      say((err instanceof Error ? err.message : "Could not read this study.") + " Your current study is unchanged.");
    } finally {
      setReading(false);
    }
  };
  const replace = (next: SavedStudy | null) => {
    if (next && next.project.query !== project.query) {
      switchLot(next);
      return;
    }
    const restored = next?.draft ?? newDraft(project);
    setDraft(restored);
    setLastSaved(restored);
    setImported(!!next);
    setRevision((v) => v + 1);
    setResetting(false);
    setPending(null);
    say(next ? RESTORE_NOTICE : "Restored starting conditions.");
    go("Flood prediction");
  };
  const valid = data && design && assessment;
  return (
    <main id="main" className="dr-wrap" ref={main}>
      <div className="dr-screen">
        <div className="dr-toolbar">
          <Link to={project.back}>
            <ArrowLeft size={16} aria-hidden />{" "}
            {measured
              ? "Start a field brief"
              : project.back.startsWith("/city/half-street")
                ? "Half Street field study"
                : project.back.startsWith("/city")
                  ? "DC lot comparison"
                  : "Field brief"}
          </Link>
          <input
            type="file"
            hidden
            ref={file}
            accept=".json,application/json"
            onChange={(e) => void read(e)}
            aria-label="Choose a saved drainage study"
          />
          <button className="dr-quiet" type="button" disabled={reading} onClick={() => file.current?.click()}>
            <FolderOpen size={17} aria-hidden />
            {reading ? "Reading…" : "Open file"}
          </button>
          <button className="dr-quiet" type="button" disabled={!valid} onClick={save}>
            <Download size={17} aria-hidden />
            Save study
          </button>
          <button className="dr-btn dr-primary" type="button" disabled={!valid} onClick={() => print("report")}>
            <Printer size={17} aria-hidden />
            Print report
          </button>
        </div>
        {notice && (
          <p className="dr-notice" role="status">
            {notice}
          </p>
        )}
        {(pending || resetting) && (
          <div className="dr-notice" role="group" aria-label="Replace current study">
            <p>
              {pending ? (
                <>
                  {pending.project.id !== project.id &&
                    (measured || !pending.project.site.ring.length ? "This study uses another site. " : "This study uses another outline. ")}
                  Restore {pending.project.site.name} · {area(pending.project.areaFt2)}? The address bar will show its starting site.
                </>
              ) : (
                "Reset to starting conditions?"
              )}{" "}
              Unsaved changes will be lost.
            </p>
            <button type="button" className="dr-btn" onClick={() => replace(pending)}>
              {pending ? "Restore study" : "Reset study"}
            </button>
            <button
              type="button"
              className="dr-quiet"
              onClick={() => {
                setPending(null);
                setResetting(false);
              }}
            >
              Cancel
            </button>
          </div>
        )}
        <header className="dr-head">
          <div>
            <p className="dr-kicker">Drainage study / {area(project.areaFt2)}</p>
            <h1>{project.site.name}</h1>
            <p>
              {project.site.location} ·{" "}
              {measured ? "Area entered by preparer" : project.jurisdiction === "unknown" ? "Hand-drawn outline" : "Mapped example"}
            </p>
          </div>
          <div className="dr-head-note">
            <p>
              Test a storm, size the outlet and check the evidence. Site conditions start as assumptions.{" "}
              <a href={guide} target="_blank" rel="noopener noreferrer">
                Field guide
              </a>
            </p>
            <p>
              <Link to="/brief">Outline your lot</Link> <span> / </span>
              {project.jurisdiction === "nyc" ? <Link to="/drainage">Try Half Street</Link> : <Link to="/drainage?lot=queens">Try Queens</Link>}
            </p>
            <MeasuredLot current={project.query} mayLeave={mayLeave} />
          </div>
        </header>
        <div className="dr-nav" role="group" aria-label="Study view" ref={nav}>
          {views.map((name, index) => (
            <button type="button" key={name} onClick={() => go(name)} aria-pressed={name === view}>
              <span aria-hidden>0{index + 1}</span>
              {name}
            </button>
          ))}
        </div>
        <div className="dr-work" key={revision}>
          <section className="dr-controls" aria-label={view + " inputs"}>
            <a
              className="dr-jump"
              href="#dr-results"
              onClick={(event) => {
                event.preventDefault();
                output.current?.focus({ preventScroll: true });
                output.current?.scrollIntoView({ block: "start" });
              }}
            >
              Jump to results ↓
            </a>
            {view === "Flood prediction" && (
              <StormControls
                {...controls}
                {...storm}
                setWeather={(weather) => {
                  update({ weather, localStorm: null });
                  setImported(false);
                  setNow(Date.now());
                }}
                setLocalStorm={(localStorm) => {
                  update({ localStorm, weather: null });
                  setImported(false);
                }}
                setPattern={(pattern) => update({ pattern })}
              />
            )}
            {view === "Drainage design" && <DesignControls {...controls} />}
            {view === "Code checks" && <CodeControls project={project} input={draft.code} update={(code) => update({ code })} />}
            {view === "Infiltration" &&
              (assessment ? (
                <InfiltrationControls e={draft.evidence} assessment={assessment} update={(evidence) => update({ evidence })} />
              ) : (
                <p>Correct the design to review the soil evidence.</p>
              ))}
            <button
              type="button"
              className="dr-quiet"
              onClick={() => {
                setPending(null);
                setResetting(true);
                window.scrollTo(0, 0);
              }}
            >
              Reset study…
            </button>
          </section>
          <section id="dr-results" ref={output} className="dr-results" aria-label={view + " results"} tabIndex={-1}>
            {data && design && assessment ? (
              <>
                {view === "Flood prediction" && <FloodResults data={data} d={design} weather={draft.weather} design={() => go("Drainage design")} />}
                {view === "Drainage design" && <DesignResults data={data} d={design} areaFt2={project.areaFt2} edit={edit} />}
                {view === "Code checks" && <CodeResults today={today} input={draft.code} result={result} />}
                {view === "Infiltration" && (
                  <>
                    <InfiltrationResults assessment={assessment} />
                    {assessment.cells.some((c) => c.active) && (
                      <div className="dr-action">
                        <div>
                          <h3>Take the targets to a provider</h3>
                          <p>
                            Print the site, layout and test targets with blank terms and signature lines. Private reports and decisions stay off this
                            worksheet.
                          </p>
                        </div>
                        <button type="button" className="dr-btn" onClick={() => print("provider")}>
                          <Printer size={17} aria-hidden />
                          Print provider worksheet
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            ) : (
              <div role="alert" className="dr-panel">
                <h2>Check the inputs</h2>
                <ul className="dr-list">
                  {Object.entries(errors).map(([k, msg]) => (
                    <li key={k}>{msg}</li>
                  ))}
                </ul>
                <p>No results, downloads or report until the measurements are valid.</p>
                <button
                  type="button"
                  className="dr-btn"
                  onClick={() => go(errors.rainIn || errors.durationMin || errors.availablePct ? "Flood prediction" : "Drainage design")}
                >
                  Edit inputs
                </button>
              </div>
            )}
          </section>
        </div>
        <div className="dr-bottom">
          <p>
            <b>Save before leaving.</b> Changes stay in this tab. A study file includes the location and private evidence. Use Open file from any
            drainage study to resume. Printing includes those records.
          </p>
          <p>
            <b>Half Street sample files</b> ·{" "}
            <a href={exampleReport} download="half-street-drainage.pdf">
              Example study (PDF)
            </a>{" "}
            ·{" "}
            <a href={exampleWorksheet} download="half-street-provider-worksheet.pdf">
              Example provider worksheet (PDF)
            </a>
          </p>
          <details>
            <summary>Model, sources and limits</summary>
            <p>
              {project.site.credit}{" "}
              {project.jurisdiction !== "unknown" && (
                <a target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/copyright">
                  OpenStreetMap · ODbL 1.0
                </a>
              )}{" "}
              The catchment covers {num(project.site.areaM2)} m². Confirm the actual catchment, utility locations and site elevations by survey.
            </p>
            <p>
              The model differences cumulative USDA TR-55 runoff (CN 98) over one-minute steps and assumes immediate delivery. Run-on and direct rain
              enter separate level storage cells. The low point receives bypass and overflow. Inlet blockage reduces intake. The pipe and outfall
              share their capacity with underdrains, which receive priority.
            </p>
            <p>
              Water above the spill elevation leaves the model. Rain, level area, inlet and outlet rates and soil conditions are uncertain. This tool
              does not model backwater, groundwater mounding, external flooding, flow paths or time-varying clogging. These are preliminary design
              calculations. Obtain engineering and agency review before construction.
            </p>
            <p>
              <a target="_blank" rel="noopener noreferrer" href={guide + "#calculations"}>
                Equations and field checklist
              </a>{" "}
              ·{" "}
              <a target="_blank" rel="noopener noreferrer" href="https://www.weather.gov/documentation/services-web-api">
                NWS data
              </a>{" "}
              ·{" "}
              <a target="_blank" rel="noopener noreferrer" href="https://hdsc.nws.noaa.gov/pfds/">
                NOAA design rain
              </a>
            </p>
          </details>
        </div>
      </div>
      {data && design && assessment ? (
        <>
          <DrainageReport {...{ project, draft, design, assessment, result, data, today, imported, now }} />
          <ProviderSchedule {...{ project, design, assessment, today }} evidence={draft.evidence} />
        </>
      ) : (
        <p className="dr-paper">This drainage study has invalid inputs. No results are available.</p>
      )}
    </main>
  );
}

function InvalidLink() {
  return (
    <main className="dr-wrap" id="main">
      <div className="dr-head">
        <div>
          <h1>Check the study link</h1>
          <p role="alert">The lot or storm could not be read. No prediction was made.</p>
          <p>
            <Link to="/drainage">Open Half Street</Link> or <Link to="/brief">outline a lot</Link>.
          </p>
        </div>
      </div>
    </main>
  );
}

function QueensStudy({ params, switchLot }: { params: URLSearchParams; switchLot: StudyProps["switchLot"] }) {
  const state = useFixture<ParkingData>(PARKING_FIXTURE_URL);
  if (state.status === "loading")
    return (
      <main id="main" className="dr-wrap">
        <p role="status">Loading the Queens lot…</p>
      </main>
    );
  const project = state.status === "ready" && projectFromParams(params, flushingSite(state.fixture));
  return project ? <Study project={project} switchLot={switchLot} /> : <InvalidLink />;
}

export default function DrainagePage() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  // Do not put private records in the URL, navigation state or browser storage.
  const [opening, setOpening] = useState<SavedStudy | null>(null);
  useEffect(() => {
    setOpening((current) => (current?.project.query === query ? current : null));
  }, [query]);
  const switchLot = (study: SavedStudy) => {
    setOpening(study);
    setParams(study.project.query);
  };
  const queens = params.get("lot") === "queens";
  const restore = opening?.project.query === query ? opening : null;
  const project = restore?.project ?? (!queens && projectFromParams(params));
  return (
    <div className="demo-page dr-page">
      <AppNav />
      <div key={query}>
        {project ? (
          <Study project={project} initial={restore?.draft} switchLot={switchLot} />
        ) : queens ? (
          <QueensStudy params={params} switchLot={switchLot} />
        ) : (
          <InvalidLink />
        )}
      </div>
      <SiteFooter />
    </div>
  );
}
