import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AppNav } from "@/components/AppNav";
import { SiteFooter } from "@/components/SiteFooter";
import { BriefWorkbench } from "@/components/brief/BriefWorkbench";
import { usePageTitle } from "@/hooks/use-page-title";
import { SITE } from "@/lib/site";
import { findGauge, MAX_GAUGE_KM, readGauge, type GaugeRecord } from "@/lib/agri/gaugeRain";
import { readGrade, readSoil, type Lookup } from "@/lib/agri/groundRecords";
import { formatArea } from "@/lib/agri/parkingFieldBrief";
import { clearDraft, readDraft, saveDraft } from "@/lib/agri/outlineDraft";
import { editOutline, startOutline, undoOutline } from "@/lib/agri/outlineEdits";
import { cleanName, middleOf, NAME_LIMIT, outlineAreaM2, outlineProblem, ownBriefSite, ownSiteParams, readOwnSite, readSpaces, type GroundLookups, type LngLat, type OwnSite } from "@/lib/agri/siteBrief";
import { lookupLocations, shortPlace, type GeocodeResult } from "@/lib/geocode";
import "@/styles/atlas.css";
import "@/styles/demos.css";
import "@/styles/site-brief.css";

// MapLibre is about 800 kB, and a reopened brief never needs it.
const OutlineMap = lazy(() => import("@/components/brief/OutlineMap"));

/** The gauge network and the published costs are for the United States. */
const COUNTRIES = "us,pr,vi,gu";
const LOT_ZOOM = 18;
const START_OVER = "start-over";

/* ------------------------------------------------------------ outline */

type Search = { status: "idle" | "searching" | "unavailable" } | { status: "found"; results: GeocodeResult[] };

// Public camera target only, never an outline, parking count or runoff observation.
const MADISON: LngLat = [-73.9959592, 40.71195435];

function OutlineStep({ initial, from, find, madison, onDone }: { initial: OwnSite | null; from: string; find: string; madison: boolean; onDone: (site: OwnSite) => void }) {
  usePageTitle("Outline your lot");
  const [draft] = useState(() => readDraft(from));
  const [outline, setOutline] = useState(() => startOutline(draft?.corners ?? initial?.corners ?? []));
  const { corners, selected } = outline;
  const cleared = outline.run === START_OVER;
  const [name, setName] = useState(draft?.name ?? initial?.name ?? (madison ? "88 Madison Street" : ""));
  // A name filled in from an address follows the next address. A typed one stays.
  const [named, setNamed] = useState(draft?.named ?? Boolean(initial?.name));
  const [spaces, setSpaces] = useState(draft?.spaces ?? (initial?.spaces ? String(initial.spaces) : ""));
  const [query, setQuery] = useState(find);
  const [search, setSearch] = useState<Search>({ status: "idle" });
  const [target, setTarget] = useState<{ center: LngLat; zoom: number } | null>(() => {
    const drawn = draft ?? initial;
    const center = drawn ? middleOf(drawn.corners) : madison ? MADISON : null;
    return center ? { center, zoom: LOT_ZOOM } : null;
  });
  const request = useRef<AbortController | null>(null);

  const keepName = useRef(false);
  keepName.current = named && name.trim() !== "";
  const go = useCallback((place: GeocodeResult) => {
    setTarget({ center: [place.lng, place.lat], zoom: LOT_ZOOM });
    if (!keepName.current) setName(cleanName(shortPlace(place.label)));
  }, []);

  // One request per submitted search: OpenStreetMap's service does not allow search-as-you-type.
  const run = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      setSearch({ status: "searching" });
      const timer = setTimeout(() => controller.abort(), 10_000);
      const found = await lookupLocations(text, controller.signal, COUNTRIES);
      clearTimeout(timer);
      if (request.current !== controller) return;
      if (found.status === "unavailable") return setSearch({ status: "unavailable" });
      setSearch({ status: "found", results: found.results });
      if (found.results[0]) go(found.results[0]);
    },
    [go]
  );
  useEffect(() => {
    if (find && !initial && !draft) void run(find);
    return () => {
      request.current = null;
    };
    // Only the address the visitor arrived with; later searches are submitted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const opened = useRef(false);
  useEffect(() => {
    // Nothing has changed yet when the page opens, and an older draft may still be wanted.
    if (!opened.current) opened.current = true;
    else if (corners.length) saveDraft({ from, corners, name, named, spaces });
    else clearDraft();
  }, [from, corners, name, named, spaces]);

  const place = useCallback((next: LngLat[], run?: string) => setOutline((o) => editOutline(o, next, run)), []);
  const select = useCallback((i: number) => setOutline((o) => ({ ...o, selected: o.selected === i ? null : i })), []);
  const undo = () => setOutline(undoOutline);
  const undoButton = useRef<HTMLButtonElement>(null);
  const removeSelected = () => {
    // The button that was pressed goes away. Undo is what a keyboard needs next, once it is enabled.
    flushSync(() => place(corners.filter((_, i) => i !== selected)));
    undoButton.current?.focus();
  };
  const problem = outlineProblem(corners);
  const spacesValid = spaces.trim() === "" || readSpaces(spaces) !== null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (problem || !spacesValid) return;
    clearDraft();
    onDone({ corners, name: cleanName(name), spaces: readSpaces(spaces) });
  };

  return (
    <main id="main" className="outline-page">
      <div className="outline-panel">
        <h1>Outline your lot</h1>
        {madison && <p>Starting at 88 Madison Street, Manhattan. <a href="/open-cities/index.html#site-title">View the mapped reference</a> · <a href="https://www.openstreetmap.org/way/325008928">© OpenStreetMap contributors</a> (<a href="https://www.openstreetmap.org/copyright">ODbL</a>). Confirm current use on site.</p>}
        <p>Mark the edge of the pavement that drains together, going around in order. Leave out buildings and planting beds: everything inside counts as asphalt.</p>
        <form
          className="place-form"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            void run(query);
          }}
        >
          <label htmlFor="outline-find">Address or place in the United States</label>
          <div>
            <input id="outline-find" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="street-address" enterKeyHint="search" />
            <button type="submit">Find</button>
          </div>
          <div role="status" className="place-status">
            {search.status === "idle" && draft && corners.length > 0 && "Your unfinished outline is back. Start over to clear it."}
            {search.status === "searching" && "Searching…"}
            {search.status === "unavailable" && "Place search is not answering. You can still zoom to the lot by hand."}
            {search.status === "found" && search.results.length === 0 && "No match. Try the street and city, or zoom to the lot by hand."}
            {search.status === "found" && search.results.length > 0 && `Showing ${search.results[0].label}.${search.results.length > 1 ? " Not it?" : ""}`}
          </div>
          {search.status === "found" && search.results.length > 1 && (
            <ul className="place-results">
              {search.results.slice(1, 4).map((r) => (
                <li key={`${r.lat},${r.lng}`}>
                  <button type="button" onClick={() => go(r)}>
                    {r.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>

        {/* Under the address on a desktop. On a phone it is pinned to the bottom of the screen, beside the map. */}
        <div className="outline-state">
          <p role="status">
            {problem ?? (
              <>
                <strong>{formatArea(outlineAreaM2(corners))}</strong> inside {corners.length} corners. {spacesValid ? "Drag a corner, or tap a side to add one." : "Check the number of parking spaces."}
              </>
            )}
          </p>
          <div>
            <button ref={undoButton} type="button" disabled={!outline.past.length} onClick={undo}>
              {cleared ? "Undo start over" : "Undo"}
            </button>
            {selected !== null ? (
              <button type="button" onClick={removeSelected}>
                Remove corner
              </button>
            ) : (
              <button type="button" disabled={!corners.length} onClick={() => place([], START_OVER)}>
                Start over
              </button>
            )}
          </div>
          <button type="submit" form="outline-form" className="demo-button" disabled={Boolean(problem) || !spacesValid}>
            Compare options
          </button>
        </div>

        <form id="outline-form" className="outline-form" onSubmit={submit}>
          <label htmlFor="outline-name">Name on the brief</label>
          <input id="outline-name" value={name} maxLength={NAME_LIMIT} onChange={(e) => { setName(e.target.value); setNamed(true); }} />
          <label htmlFor="outline-spaces">Parking spaces, if you have a count</label>
          <input id="outline-spaces" value={spaces} inputMode="numeric" onChange={(e) => setSpaces(e.target.value)} aria-invalid={!spacesValid} aria-describedby="outline-spaces-hint" />
          <p id="outline-spaces-hint" className="outline-hint">
            {spacesValid ? "Leave it empty if you don’t. The brief will say none was supplied." : "Use a whole number from 1 to 9999, or leave it empty."}
          </p>
          <button type="submit" className="demo-button" disabled={Boolean(problem) || !spacesValid}>
            Compare options
          </button>
        </form>
        <p className="outline-privacy">
          No account. The outline lives in the link, and an unfinished one stays in this tab until you close it. A lot is kept on this device only if you save it to Sites. Searches go to OpenStreetMap and imagery comes from Esri. To make the brief, the outline goes to USDA and its position to USGS for soil and slope, and an approximate location goes to the NOAA regional climate centers for rain.{" "}
          <a href={SITE.feedbackUrl}>Send feedback</a> if you get stuck. It opens a public GitHub issue.
        </p>
      </div>
      <Suspense fallback={<div className="outline-map"><p className="outline-map-note">Loading the map…</p></div>}>
        <OutlineMap corners={corners} onChange={place} selected={selected} onSelect={select} target={target} />
      </Suspense>
    </main>
  );
}

/* -------------------------------------------------------------- brief */

type Rain = { status: "loading" | "failed" | "none"; gauge: null; at: Date } | { status: "ready"; gauge: GaugeRecord; at: Date };

const GAUGE_ID = /^[A-Z0-9]{11}$/;

function useGauge(corners: LngLat[], pinned: string | null): [Rain, () => void] {
  const [rain, setRain] = useState<Rain>(() => ({ status: "loading", gauge: null, at: new Date() }));
  const [attempt, setAttempt] = useState(0);
  // A link that names a gauge gets that gauge or none, never a substitute.
  const [gaugeId] = useState(pinned);
  const [at] = useState(() => middleOf(corners));
  useEffect(() => {
    const controller = new AbortController();
    setRain({ status: "loading", gauge: null, at: new Date() });
    const lookup = gaugeId === null ? findGauge(at, controller.signal) : GAUGE_ID.test(gaugeId) ? readGauge(gaugeId, at, controller.signal) : Promise.resolve(null);
    lookup
      .then((gauge) => setRain(gauge ? { status: "ready", gauge, at: new Date() } : { status: "none", gauge: null, at: new Date() }))
      .catch(() => {
        if (!controller.signal.aborted) setRain({ status: "failed", gauge: null, at: new Date() });
      });
    return () => controller.abort();
  }, [at, gaugeId, attempt]);
  return [rain, () => setAttempt((n) => n + 1)];
}

const LOADING: GroundLookups = { soil: { status: "loading" }, grade: { status: "loading" } };

/** Soil map and lidar for the lot, each on its own: one failing does not hold up or hide the other. */
function useGround(corners: LngLat[]): [GroundLookups, () => void] {
  const [ground, setGround] = useState(LOADING);
  const [attempt, setAttempt] = useState(0);
  const [lot] = useState(corners);
  useEffect(() => {
    const controller = new AbortController();
    setGround(LOADING);
    const settle = <K extends keyof GroundLookups>(key: K, value: GroundLookups[K]) => {
      if (!controller.signal.aborted) setGround((g) => ({ ...g, [key]: value }));
    };
    const read = <T,>(record: T | null): Lookup<T> => (record === null ? { status: "none" } : { status: "ready", record });
    readSoil(lot, controller.signal).then((r) => settle("soil", read(r)), () => settle("soil", { status: "failed" }));
    readGrade(lot, controller.signal).then((r) => settle("grade", read(r)), () => settle("grade", { status: "failed" }));
    return () => controller.abort();
  }, [lot, attempt]);
  return [ground, () => setAttempt((n) => n + 1)];
}

function OwnBrief({ own, pinnedGauge, editQuery }: { own: OwnSite; pinnedGauge: string | null; editQuery: string }) {
  const [rain, retry] = useGauge(own.corners, pinnedGauge);
  const [ground, retryGround] = useGround(own.corners);
  const site = useMemo(() => ownBriefSite(own, rain.gauge, rain.at, ground), [own, rain, ground]);
  const failed = [ground.soil.status === "failed" && "USDA soil map", ground.grade.status === "failed" && "USGS lidar"].filter(Boolean);
  return (
    <main id="main" className="field-page">
      <header className="field-page-head">
        <Link to={`/brief?${editQuery}`} className="demo-back">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Edit the outline
        </Link>
        <span className="editorial-kicker">Field brief / Your site</span>
        <h1>Compare two retrofits</h1>
        <p>Same lot, same storm. Change one option, see what moves, and print the page for your visit.</p>
      </header>
      <BriefWorkbench
        site={site}
        waiting={rain.status === "loading" ? "Reading the nearest complete rain record…" : null}
        readingGround={ground.soil.status === "loading" || ground.grade.status === "loading"}
        aside={
          <>
            {rain.status === "ready" ? (
              <p className="field-gauge">Rain days come from {rain.gauge.name}, {Math.max(1, Math.round(rain.gauge.distanceKm / 1.609344))} mi away.</p>
            ) : rain.status === "failed" ? (
              <p className="field-gauge" role="alert">
                The rain record service did not answer. The first inch still works. <button type="button" onClick={retry}>Try again</button>
              </p>
            ) : rain.status === "none" ? (
              <p className="field-gauge" role="status">
                {pinnedGauge === null ? `No NOAA daily gauge within ${Math.round(MAX_GAUGE_KM / 1.609344)} mi has a near-complete record for 2015–2024.` : "The gauge named in this link has no usable record."} Only the first inch is available.
              </p>
            ) : null}
            {failed.length > 0 && (
              <p className="field-gauge" role="status">
                The {failed.join(" and ")} did not answer. The numbers don’t use {failed.length > 1 ? "them" : "it"}, and the brief says so. <button type="button" onClick={retryGround}>Try again</button>
              </p>
            )}
          </>
        }
        siteSources={
          <>
            <h4>Data</h4>
            <ul>
              <li>Outline: drawn by the preparer over Esri World Imagery. The area is measured on the WGS84 ellipsoid. It is only as good as the drawing, and imagery can be years old or off by several feet.</li>
              <li>
                Rain: daily totals for 2015–2024 from the nearest NOAA gauge missing no more than 5% of days, read through the <a href="https://www.rcc-acis.org/">Applied Climate Information System</a>. Missing days and multi-day totals are left out, never counted as dry.
              </li>
              <li>
                Soil: the map unit covering most of the outline, from the USDA NRCS soil survey through <a href="https://sdmdataaccess.nrcs.usda.gov/">Soil Data Access</a>. Survey units cover several acres and can miss what is under one lot.
              </li>
              <li>
                Slope: a flat plane fitted to ground heights inside the outline, from the USGS <a href="https://www.usgs.gov/3d-elevation-program">3D Elevation Program</a>, and only where its grid is 3 m or finer. No direction is given under 0.5%, or where one plane fits poorly.
              </li>
            </ul>
          </>
        }
      />
    </main>
  );
}

const SiteBriefPage = () => {
  const [params, setParams] = useSearchParams();
  const [outline, name, spaces] = [params.get("outline"), params.get("name"), params.get("spaces")];
  // Rebuilt only when the lot itself changes, not when a slider rewrites the query.
  const own = useMemo(
    () => readOwnSite(new URLSearchParams([["outline", outline ?? ""], ["name", name ?? ""], ["spaces", spaces ?? ""]])),
    [outline, name, spaces]
  );
  const editing = params.get("edit") === "1";
  const madison = params.get("site") === "madison" && !params.has("outline") && !params.has("find");
  const find = (params.get("find") ?? "").trim();
  // Which unfinished outline belongs here. A damaged link gets none, so nobody mistakes another lot for it.
  const from = own ? `edit:${outline}` : outline ? "damaged" : madison ? "madison" : find ? `find:${find}` : "";
  const scenario = Object.fromEntries(["storm", "depth", "basis", "garden", "paving", "gardencost", "pavingcost"].flatMap((k) => (params.has(k) ? [[k, params.get(k)!]] : [])));
  const finish = (site: OwnSite) => {
    const next = { ...ownSiteParams(site), ...scenario };
    // Back returns to the drawing with its corners, not to a blank map.
    setParams({ ...next, edit: "1" }, { replace: true });
    setParams(next);
  };
  return (
    <div className="atlas-app demo-page">
      <AppNav />
      {own && !editing ? (
        <>
          <OwnBrief key={outline} own={own} pinnedGauge={params.get("gauge")} editQuery={new URLSearchParams({ ...ownSiteParams(own), ...scenario, edit: "1" }).toString()} />
          <SiteFooter />
        </>
      ) : (
        <>
          {outline && !own && (
            <p className="outline-broken" role="alert">
              That link’s outline could not be read, so no brief was made. Mark the lot again.
            </p>
          )}
          <OutlineStep key={own ? "edit" : madison ? "madison" : "new"} initial={own} from={from} madison={madison} find={find} onDone={finish} />
        </>
      )}
    </div>
  );
};

export default SiteBriefPage;
