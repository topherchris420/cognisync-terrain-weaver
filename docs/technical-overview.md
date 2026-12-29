# Mannahatta: technical overview

The full account of the instrument: what it models, how evidence travels, how it is tested, and where it fails. For the short version, start with the [README](../README.md).

**Under the same rainfall, what changes when we change the ground?**

Mannahatta gives that question a place on the map. Use the research prototype
(package version `0.5.0`) to compare terrain and land-cover assumptions and
save the inputs behind each scenario.

Built by [Vers3Dynamics](https://vers3dynamics.com), the project brings historical ecological reconstruction, imagery-based land-cover estimates, terrain routing, intervention design, and verifiable experiment files into one map-based research workspace.

It is **not** a flood-warning system, a calibrated drainage model, or a claim that AI can predict where flooding will happen. Its value is in making assumptions inspectable, comparisons controlled, and conclusions challengeable.

[**Open the map studio**](https://phaseroot.vercel.app/analyze) · [**Explore the workflow**](#start-with-a-place) · [**Run locally**](#run-locally) · [**Review the experiments**](../experiments/INDEX.md) · [**Read the scientific boundary**](#scientific-boundary)

![Illustrative NOW/POSSIBLE rainwater counterfactual under identical rainfall](images/bounded-counterfactual.svg)

*Calculated illustration, not a measured site outcome or an application screenshot. Under 50 mm of rain, a hypothetical 1,000 m² paved site generates 44 m³ of bulk runoff. Replacing half the area with trees and half with bioswales yields 7.5 m³ in the fixed-coefficient model, at an assumed $55,000 installation cost. Spatial routing is a separate calculation.*

## The project in one minute

| Question | What Mannahatta lets you do | Evidence boundary |
|---|---|---|
| **What was here?** | Examine available Welikia/Mannahatta historical ecological reconstruction and time-indexed imagery. | Reconstructed ecology is not surveyed historical geography or a history of unoccupied land. |
| **What is here now?** | Inspect imagery, estimate a five-class surface mix, compute a land-retention score, and vary uncertain cover. | AI-inferred land cover is not a field survey; the score is a screening index. |
| **What if the surface changed?** | Draw eligible interventions, explore budget-constrained mixes, and rerun the **same** storm and terrain. | A scenario is not a construction plan, and modelled runoff is not flood probability. |
| **Can someone reproduce this?** | Export an experiment with inputs, provenance, sealed forcing, substrate hashes, and calculated outputs; verify and replay it. | Replay verifies computation and identities, not the accuracy of every source assumption. |

### A first study, without needing a live classification

1. Open the [map studio](https://phaseroot.vercel.app/analyze) and select **Explore an example**. Its illustrative status remains attached to the study and exported evidence.
2. Open **Overview** to inspect surface composition, provenance, score, and uncertainty.
3. Open **Storm**, select rainfall and grid resolution, and run a one-hour event.
4. Open **Mitigation** to explore budget and target constraints. Use **Sketch along the flow paths** for an editable bioswale starting point, or draw your own eligible interventions.
5. Rerun the sealed event. The split map keeps the origin of the land cover visible even with the study sheet hidden. Inspect both the change in runoff and **where the water moved** on the routing grid. On a phone, lower the study sheet to see the result on the map.
6. Export **experiment evidence JSON** and reopen it in the browser, or verify it through the CLI.

For every analysis, ask two questions: **what changed?** and **what remained identical?** If the storm, ground model, study extent, classification, or substrate identity changes, the project will not label the pair a controlled NOW/POSSIBLE comparison.

### How the evidence travels

~~~mermaid
flowchart LR
  A["Imagery + land-cover estimate"] --> C["Study context + score"]
  B["Historical reconstruction"] --> C
  C --> D["Sensitivity + interventions"]
  E["Elevation + hashed urban substrate"] --> F["Sealed same-storm routing"]
  D --> F
  F --> G["NOW / POSSIBLE + spatial difference"]
  G --> H["Evidence JSON"]
  H --> I["Identity checks + deterministic replay"]
~~~

AI may propose a surface classification or an explanation. **Deterministic code** calculates scores, water balance, allocation, spatial eligibility, comparison identities, and replay checks.

### An important result, not a footnote

The held-out September 29, 2023 street-flooding test found **AUC 0.50** for routed accumulation versus **0.62** for a simple low-elevation baseline. The routed hotspots did **not** locate reported flooding better than the baseline ([R5](../experiments/routing/R5-311-association-holdout/REPORT.md)). The current classifier also shows material disagreement with independent reference land cover and variation across repeat runs ([C1](../experiments/classification/C1-nlcd-agreement/REPORT.md), [C2](../experiments/classification/C2-repeat-stability/REPORT.md)).

These are research findings, not embarrassing details to hide. The interface and experiments preserve them so that a persuasive map cannot outrun its evidence.

### Guided demonstrations (new, exploratory)

[`/demos`](https://phaseroot.vercel.app/demos) offers three one-minute cases that need no account and no live classification:

| Case | What you can change | Evidence |
|---|---|---|
| **A municipal parking lot in Queens** | Share of the lot given to bioretention, permeable paving or tree trenches | OSM outline, ten years of Central Park daily rain, published U.S. unit-cost ranges; a storage-capture screening model, not a design |
| **A vineyard in Kakheti, Georgia** | Season, spectral index (NDVI or NDMI), inter-row cover, row direction and irrigation strategy | Sentinel-2 L2A field statistics compared with the field's own history, a FAO-56 soil-water balance on reanalysis weather, RUSLE as a relative erosion index |
| **A degraded hillslope** | Restoration strategy, storm size, slope and soil group | Illustrative only; it stands for no real place |

Before a site visit, the [front page](https://phaseroot.vercel.app/) takes a U.S. address to a [field brief](https://phaseroot.vercel.app/brief). Outline the lot, compare two retrofit options under the same storm and print one page. A scaled aerial for marking up and the full calculation, with a spreadsheet, sit beside it. The [Queens brief](https://phaseroot.vercel.app/demos/parking-lot/brief) uses the lot above and keeps its conflicting parking counts visible ([sample PDF](product/flushing-field-brief.pdf)). [How the brief is calculated](product/demonstrations.md#field-brief).

**Drainage study.** Follow a layout or enter a measured area to run [a one-minute water balance](product/drainage.md) for two separate treatment cells, a shared outlet and a single low point. The [solver](../src/lib/drainage/route.ts) uses increments of cumulative CN 98 runoff. It accepts a manual event, an interval CSV with optional observed depths or an opt-in NWS grid series for mapped sites. The terrain-routing experiment is independent. [Code checks](../src/lib/drainage/code.ts) take project records and [native-soil credit](../src/lib/drainage/infiltration.ts) requires reviewed tests. A reported approval or signed guarantee changes no hydraulic input. [Local files](../src/lib/drainage/record.ts) carry inputs for recalculation. The app does not verify signatures.

| Route | What it is |
|---|---|
| `/` | Front page. A link with `lat` and `lng` still opens the map studio |
| `/brief` | Field brief for your own lot |
| `/drainage` | Preliminary drainage design, low-point flood prediction, code checks and field acceptance. Use `?lot=queens` for Queens. |
| `/sites` | Lots you saved: checks, evidence, changes and sign-offs. Kept in the browser ([how it works](product/demonstrations.md#sites)) |
| `/demos` | The three cases, and the Queens brief |
| `/analyze` | The map studio described in the rest of this document |
| `/dashboard` | Studies: every place scanned in the map studio |

Every number is stamped as an observation, reference dataset, model estimate, assumption or hypothetical change, and each case ends with *how reliable is this?* and *what decision could this support?* None is independently validated. Vegetation stress is never presented as a diagnosis: on the real vineyard the alert fired in 4 of 8 seasons, too often to send to a grower without calibration, and the page says so. Design, method and commercial notes are in [docs/product](product/README.md); the agriculture experiments are A1–A3 in [experiments/INDEX.md](../experiments/INDEX.md).

## Find your way around

- **Using the instrument:** [Study workflow](#start-with-a-place) · [Guided flow-path sketch](#a-starting-sketch-not-a-site-plan) · [Historical view](#explore-and-share-a-historical-view) · [Three evidence frames](#three-questions-different-evidence)
- **Planning and uncertainty:** [Catalyst allocation](#what-would-have-to-change) · [Classification sensitivity](#what-if-the-classification-is-wrong) · [Water models](#two-water-models-explicit-limits)
- **Engineering and reproducibility:** [AI/code boundary](#ai-proposes-deterministic-code-decides) · [Urban substrate](#urban-substrate) · [Evidence and replay](#evidence-that-travels) · [Architecture](#architecture)
- **Build and validation:** [Local development](#run-locally) · [Experiments](#how-we-test-the-model) · [Research priorities](#research-priorities) · [Contributing](#contributing-to-the-instrument) · [Scientific boundary](#scientific-boundary)

---

## Start with a place

The workspace follows one question: **could this place absorb more rain?** Each step keeps its next action visible beneath the scrolling panel. Overview leads with the estimated surface mix; storm results lead with runoff; comparison leads with the amount and direction of change under identical inputs. Score calculations, sources, terrain detail, recorded rainfall and aggregate planning remain available in expandable sections. Failed map initialization is reported in setup, and map-dependent drawing controls explain why they are unavailable.

New visitors can open **Explore an example** before the satellite feed is ready. **Explore the map** clears the setup panel; **Choose a study area** brings it back. Place search runs when you press Enter or **Search**, never as you type, because [OpenStreetMap's usage policy](https://operations.osmfoundation.org/policies/nominatim/) forbids that. It announces loading, clears old results when you type a new query, and offers a retry if the service fails or times out.

1. Open the map and choose **Explore an example**. The fixture works without an AI classification request; its status stays visible in exports.
2. In **Overview**, inspect the composition, historical reconstruction where available, and vegetation–pavement sensitivity. Live scans also expose the captured imagery.
3. In **Storm**, choose rainfall and resolution, then route a one-hour design event. Its forcing is sealed for the comparison.
4. In **Mitigation**, ask Catalyst what a target and budget permit. Start with **Sketch along the flow paths** or draw supported interventions yourself. Review each shape's clipped, eligible area before treating its modeled effect as meaningful.
5. Rerun the sealed storm and compare **NOW / POSSIBLE** with the synchronized map view. Then read **where the water moved**: the cells that carry less water on the redesigned surface, the drawing's own footprint on the grid, and how far downstream the change reaches.
6. Export the study or its **experiment evidence JSON**, including inputs, drawings, coefficients, forcing, routed results and the spatial difference. **Open an experiment file** reopens it: every identity is verified and the pair is routed again by the running build before anything is shown.

Each study tab explains the next step based on the work actually completed. You can visit tabs in any order; Compare points you to the missing storm, drawing or rerun. **Locate study on map** returns to the analyzed extent, and **Show study** restores a collapsed panel without clearing your inputs. Tabs expose their content to assistive technology and keep keyboard focus when panels reopen. Resetting a study with a storm, drawings or reopened evidence offers JSON export before clearing the workspace.

**On phones**, the study workbench is a bottom sheet, not a panel that permanently hides the map. After a storm routes or a starting sketch is placed, it lowers to show the spatial result. Tap the accessible grip (or swipe down/up) to lower or expand it. The lowered sheet retains a short legend: modeled flow concentration is **not flood depth**, and the controlled-pair summary reports the runoff difference under the **same storm**. Green means the modeled cells carry less water; amber means more. Small percentage changes remain visible rather than rounding to zero.

Live imagery, historical rasters and elevation require their external services. If elevation cannot load, a deterministic slope is explicitly **illustrative**. The terrain loader also rejects partially downloaded tiles or non-finite samples rather than filling missing cells with the regional mean and calling the result observed. Historical storm events are drawn from complete, contiguous UTC hourly records; missing precipitation is not silently replaced with zero, and drizzle within an event contributes to the same depth used by its hyetograph. Unavailable archive requests can be retried. Example land cover never becomes a measurement merely because the terrain loaded successfully.

### A starting sketch, not a site plan

After a baseline storm is routed, **Mitigation → Sketch along the flow paths** can propose up to six editable bioswale strips (6 m wide by default) near the upper reaches of modeled paths. The same storm inputs produce the same sketch. The shapes enter the **ordinary intervention editor**, are checked and clipped by the same spatial eligibility rules as hand-drawn polygons, and can be edited, deleted, or extended before rerunning the sealed storm. If no usable paths or valid eligible area exist, the sketch cannot manufacture a feasible design.

This is **a demonstration of the comparison instrument, not an optimized placement or flood-protection recommendation**. The current model changes the rain landing on a drawn surface; a bioswale shape does **not** intercept water routed into it from upstream. An upstream sketch mainly makes the modeled change easier to trace downstream. Routing hotspots themselves did not beat low elevation at locating reported flooding ([R5](../experiments/routing/R5-311-association-holdout/REPORT.md)). The source and tests are in [`flow-sketch.ts`](../src/lib/counterfactual/flow-sketch.ts) and [`flow-sketch.test.ts`](../src/lib/counterfactual/flow-sketch.test.ts).

### Explore and share a historical view

The timeline keeps the selected era in view. Use its previous/next buttons, arrow keys, or Home/End to move through the published years. **Compare** opens a full-screen, synchronized three-map view starting with the selected era. Each pane reports its own imagery status and coverage as you pan; a late-loading pane joins the current camera. Escape closes comparison and returns keyboard focus to its opening control. Narrow screens use flat comparison maps to limit terrain memory.

**Share** copies the location, zoom, selected era, 3D setting and relief scale. A map link does not contain the analysis, drawings or storm results; use experiment JSON for those. Older location-only links still open normally.

PDF generation and the storm hydrograph load on demand. A failed PDF export can be retried, and a failed chart load leaves the rest of the study available.

## Three questions, different evidence

| Frame | What it contains | What it does not establish |
|---|---|---|
| **1609 — what was** | Welikia ecological reconstruction reduced to block bounding boxes where coverage exists; a separately labeled island-wide reference score of 79.1 | Surveyed historical boundaries, a complete settlement history, or the history of an arbitrary block outside coverage |
| **Present — what is** | Captured imagery, inferred five-class land cover and deterministically derived score | A surveyed surface map, measured infiltration or validated flood probability |
| **Possible — what could be** | Interventions evaluated with the same coefficients and, for routed pairs, the same storm and terrain | A forecast, construction approval or prediction of political adoption |

Beneath all three sits a fourth question: **how do we know?** Overview lists every component — reconstruction, classification, score, coefficients, elevation, routing, interventions — with the kind of number it produces and how far it has been tested, generated from the committed [experiments](../experiments/INDEX.md) rather than written by hand.

Mannahatta's historical frame concerns land inhabited and shaped by the Lenape. An ecology reconstruction is not an account of empty or untouched land. The written five-class benchmark is this application's estimate informed by the Mannahatta/Welikia descriptions, **not a five-class dataset published by WCS**. The reconstructed block index is a different source and must retain its own transformation notes.

## What would have to change?

Catalyst is available in Mitigation as an inspectable planning envelope. Enter a target score and installation budget to see:

- current and achievable scores;
- the unconstrained surface ceiling and budget-constrained ceiling;
- the remaining gap and binding constraint;
- a least-cost mix when the target is reachable, or the highest attainable score otherwise.

The solver uses the upper cost/retention envelope for each source surface. It can replace a cheaper intervention with a more effective one: trees and bioswales compete for the same pavement. A simple greedy list of whole intervention types cannot solve that problem correctly. A $0 budget means no spending.

Each recommended intervention opens into its assumption chain: source surface, eligibility, area, retention change and unit cost with their registry basis, modeled effect, cost and limitation. The panel also says whether the target still holds when land cover is off by the measured classification error; plans sized exactly to a target usually do not ([I3](../experiments/interventions/I3-classification-uncertainty/REPORT.md)).

This is a **continuous aggregate allocation**, not parcel engineering. It assumes all classified source area is available. The spatial editor applies a separate eligibility contract; green roofs and permeable pavement remain unavailable in the current main workstation because their mapped eligibility layers are not loaded. Trees and bioswales carry explicit feasibility caveats. An aggregate proposal does not silently place polygons or become a routed result.

Installation assumptions are USD/m²: trees **45**, bioswales **65**, permeable pavement **150**, green roofs **180**. Source year, local geography and inflation basis are not documented. Maintenance, replacement, permitting and land acquisition are excluded. Annual retention and monetized benefit are scenario assumptions, not audited returns. Cost rankings are conditional on these rates.

## What if the classification is wrong?

The land-cover classifier is the largest measured uncertainty source. Its outputs are coarse: 82% of stored class values are multiples of 5. They are unstable: one frame classified 24 times received 15 different compositions, with water anywhere from 0 to 45% and pervious share spanning 29 percentage points ([C2](../experiments/classification/C2-repeat-stability/REPORT.md)). Against the independent USGS NLCD 2021 map, pervious share differs by 6.7 points on average across 16 frames ([C1](../experiments/classification/C1-nlcd-agreement/REPORT.md)).

Overview offers a bounded experiment: transfer percentage points between vegetation and pavement, preserving the other classes and total area, and see the pavement, score and 50 mm bulk-runoff range. The default range is **benchmark-derived (±7 pp)**; the repeat-run range (±15 pp) or a chosen what-if are alternatives. Transfers stop when a source class runs out. It leaves the stored analysis untouched.

This is **sensitivity analysis, not a statistical confidence interval**. It does not quantify every source of error, and NLCD has its own. The shared input contract rejects incomplete, negative, non-finite or materially unbalanced compositions before accepting classifier/MCP percentages. Scores are computed by code, not accepted from a model narrative.

## Two water models, explicit limits

### Bulk land budget

The score is a weighted screening index normalized over land:

`score = 100 × Σ(land-cover share × retention weight) / total land share`

| Class | Retention weight |
|---|---:|
| Vegetation | 0.80 |
| Bare soil | 0.70 |
| Buildings | 0.10 |
| Pavement | 0.12 |
| Open water | Excluded from the land denominator |

Scenario costs and water volumes use physical land area, excluding open water. The rainfall workbench compares 10, 25, 50, 100 and 200 mm, with a continuous 0–200 mm control and an accessible table. For every depth, retained volume + runoff = rain on land.

Fixed coefficients yield linear responses: this model **cannot identify saturation or a storm intensity at which an intervention stops working**. Its rainfall presets are exploratory depths, not sourced return periods.

### Terrain routing

The browser loads Terrarium elevation onto a finite grid and routes water with D8 over static **fill-and-spill** (routing v2): closed depressions hold up to their volume and spill the rest, and cells at or below 0 m are treated as receiving tidal water. The original D8 stranded a median 81% of routed water in single-cell pits and in Terrarium artefacts as deep as −14 km; the analytic pit and flat cases now pass, although **the isolated-peak boundary case still fails** ([R1](../experiments/routing/R1-synthetic-terrains/REPORT.md), [R2](../experiments/routing/R2-resolution-sensitivity/REPORT.md)). Intervention modifiers are weighted by the share of each cell a drawing covers, so credited area no longer depends on resolution. A synthetic slope is used and labeled if elevation is unavailable. NOW and POSSIBLE share rainfall, duration, resolution and elevation identity; edited futures invalidate the previous comparison. Surface identities include study bounds and classified cover.

A controlled pair is also subtracted cell by cell. The **difference layer** colours the cells through which the redesigned surface sends less water (and any through which it sends more), outlines the drawing's own cells, and reports how far downstream the change reaches; the ledger beside it keeps the avoided runoff, because water is counted at every cell it passes. A pair that differs in anything but the drawn surface has no difference layer, only a list of what differs. Like every routed quantity, it shows where this model sends water, not where flooding becomes less likely.

**Routed zones did not locate reported flooding.** On a preregistered held-out storm (29 September 2023, 145 NYC street-flooding reports across 68 of 208 study areas), routed accumulation ranked reported locations no better than chance (AUC 0.50), while simply ranking low ground did better (0.62) ([R5](../experiments/routing/R5-311-association-holdout/REPORT.md)). Flow directions also change with the elevation source for about two thirds of cells ([R3](../experiments/routing/R3-dem-source-sensitivity/REPORT.md)). Read the map as where this model sends water, not where flooding is likely. The app says so beside every routed result.

The engine conserves rain across retained/infiltrated, stored and runoff terms; runoff is further split into water ponded in depressions and water leaving the extent. It constructs a volume-scaled triangular hydrograph. **The hydrograph shape is prescribed, not calibrated discharge.** Accumulation divided by cell area is an equivalent routing metric, not hydraulically solved standing-water depth. Display severity is relative within a run, so colored zones must not be read as official hazard categories.

No calibrated sewers, storm surge, antecedent moisture or surveyed soil profiles are present. Both water models now draw on one coefficient set: routing retains exactly what the land budget retains, and rain on open water counts as runoff to the receiving water, not retention ([H1](../experiments/hydrology/H1-cross-model-consistency/REPORT.md)). Their totals differ only because routing covers the whole extent, water included.

Against the NRCS curve-number method, the fixed coefficients cannot reproduce how runoff grows with storm depth; bare soil and roofs trip their review wires ([H2](../experiments/hydrology/H2-curve-number-benchmark/REPORT.md), [tripwires](../experiments/TRIPWIRES.md)).

## AI proposes; deterministic code decides

AI classifies imagery and proposes explanatory recommendations. Code calculates scores, allocations, budgets, eligibility, routing and comparison identities.

MCP currently exposes scan read/write operations and deterministic land-cover scoring. Authenticated writes use the signed-in user's access rules. They validate complete percentage compositions and recompute scores; scan reads also return scores recomputed from land cover, with any stale stored value alongside. They do **not** yet provide a full storm-planning benchmark, a complete action audit trail, or an autonomous planning loop. User- or agent-supplied cover is not independent observational evidence.

The old `/tactical` operating-picture demonstration generated synthetic hazards around arbitrary coordinates. It is retired from public navigation; existing links now explain the limitation and return to the actual workstation. Its internal demo components remain in the repository for traceable future work.

## Urban substrate

Beneath every study sits a compiled, versioned city state: building footprints, street centrelines and their graph, shoreline and open water, street trees, park properties, NLCD reference land cover and ground elevation, compiled from NYC and federal open data into deterministic 512 m tiles (2,048 m simplified context tiles beyond).

```
public records → frozen source fixtures → normalised records → deterministic tiles + manifest → study extent → experiment → replay
```

- **Provenance.** Each source keeps its provider, dataset id and version stamp, exact query, retrieval time, licence and record-set SHA-256; every layer and attribute names its evidence status (measured, reported, reference, modeled). Unknown values stay `null` and are counted, never filled.
- **Determinism.** The same records compile to byte-identical tiles and the same manifest hash, whatever the clock or record order ([S1](../experiments/substrate/S1-substrate-determinism/REPORT.md)); `npm run validate` also proves the published tiles are exactly what the frozen sources compile to.
- **Identity in every experiment.** Each routed run records the substrate it was made with; NOW and POSSIBLE must share it; exports carry the tile ids and hashes; replay reconstructs every tile or fails with the tile, the expected hash and the actual one.
- **Limits.** One 2.56 km square of Lower Manhattan for now (elsewhere: "outside coverage"). The substrate is reproducible, not validated. D8 routing does not read its geometry yet, and nothing in it changes the AI land cover. Its surface-flow graph is an experimental structure for a future D8 comparison, not a drainage model.

A synthetic perception benchmark foundation sends only RGB to the classifier and scores it against scenes with known composition, e.g. nadir renders from BoundlessNYC. It is labelled a **synthetic diagnostic benchmark**, never real-world accuracy; its experiment ([C4](../experiments/classification/C4-synthetic-semantic-agreement/REPORT.md)) has no frozen scenes yet and reports inconclusive.

The compiler, tiling, near/far loading, junction clustering and source documentation follow ideas from [BoundlessNYC](https://github.com/mkturkcan/boundless-nyc) by Mehmet Kerem Turkcan (MIT code; ODbL compiled city), reimplemented here; no BoundlessNYC code or data is included. Details, tile format and limitations: [docs/urban-substrate.md](urban-substrate.md).

## Evidence that travels

| Export | Included | Boundary |
|---|---|---|
| CSV / GeoJSON | Study identity, extent, cover, score, model label, example/provenance status and caveat | Geometry is the study boundary, not a flood extent |
| PDF | Analysis summary, explicit provenance labels on every page, optional aggregate scenario | Does not contain the routed storm pair |
| Experiment JSON (v4) | Question, every key value with its evidence status, model/assumption versions and code commit, cover, extent, drawings, registry, sealed storm, **elevation grid**, **urban substrate identity** (version, manifest hash, tile hashes, sources), routed outputs, the controlled-variable check, **where the water moved** (spatial difference summary), validation evidence, evidence hash | Does not embed imagery, so the classification itself cannot be replayed; per-cell water is recomputed on replay, never read from the file |

`npm run replay -- study.json` verifies the evidence hash, storm seal and elevation identity, reconstructs every recorded substrate tile from its hash, re-routes NOW and POSSIBLE and compares every volume and the spatial difference; a tampered file or tile fails. A NOW/POSSIBLE pair is only exported as a comparison if storm, extent, resolution, land cover, terrain, model and urban substrate are identical and only the drawn surface differs. The evidence hash is not a cryptographic signature.

The same verification runs in the browser. **Open an experiment file** (on the intro panel or the Export step) parses the file, fetches the substrate tiles it names from the published store and checks their hashes, routes NOW and POSSIBLE again with the running build, and only then loads the study, with every check listed beside it. The score is recomputed from the file's land cover; the routed results shown are the build's own; the file's recorded results are only compared with them. A file that fails a check still opens and says which check; a storm whose seal does not verify is not loaded at all. v2 and v3 exports reopen too. Identities are computed with engine-independent arithmetic, so a file exported from a browser reproduces on the command line and the other way round ([REVISIONS §6](../experiments/REVISIONS.md)). The share action still reopens a **map view**.

## Architecture

| Domain | Implementation |
|---|---|
| Map and study orchestration | `src/pages/Analyze.tsx`, MapLibre, `MapEditor`, `DifferenceLayer` |
| Aggregate physics and planning | `src/lib/absorption.ts`, `scenario.ts`, `paired-storm.ts`, `catalyst.ts` |
| Sensitivity | `src/lib/land-cover-sensitivity.ts` |
| Spatial constraints, identity and the spatial difference | `src/lib/counterfactual/` (`controlled.ts`, `difference.ts`, `intervention-feature.ts`) |
| Guided bioswale sketch | `src/lib/counterfactual/flow-sketch.ts`, `src/components/analyze/FlowSketchOffer.tsx` |
| Responsive study controls | `src/components/analyze/SheetGrip.tsx`, `SheetSummary.tsx`; layout in `src/pages/Analyze.tsx` |
| Local terrain routing | `src/lib/hydrology/` |
| Historical reconstruction and era imagery | `src/lib/historical/`, `public/data/welikia-1609-blocks.json`; sources and verification in [docs/historical-imagery.md](historical-imagery.md) |
| Evidence that travels and returns | `experiment-export.ts`, `experiment-replay.ts`, `experiment-import.ts`, `geo.ts`, `pdf-export.ts` |
| Validation harness | `src/lib/validation/`, `experiments/`, `scripts/experiment.ts` |
| Evidence status, ledger, assumption registry | `src/lib/evidence/`, `src/lib/assumptions/registry.ts` |
| AI classification and persistence | Supabase `analyze-terrain`; shared `land-cover.ts` contract |
| Agent interfaces | `src/lib/mcp/`; generated Supabase MCP bundle |
| Urban substrate (compiler, tiles, graphs, loader, replay checks) | `src/lib/urban-substrate/`, `public/substrate/`, `scripts/substrate.ts`, `docs/urban-substrate.md` |
| Synthetic perception benchmark | `src/lib/perception/`, `scripts/synthetic-benchmark.ts` |

The local D8 engine is the main workstation path. The separate `run-simulation` edge function and Python reference backend still exist; they are not prerequisites for local storm experiments. Large map/application bundles remain a performance limitation.

## Run locally

Use **Node 22** and **npm**, matching CI. `package-lock.json` is canonical.

```bash
git clone https://github.com/topherchris420/cognisync-terrain-weaver.git
cd cognisync-terrain-weaver
npm ci
npm run dev -- --host 127.0.0.1
```

Open [http://127.0.0.1:43147](http://127.0.0.1:43147). Create a local, **uncommitted** `.env.local` with the browser-safe project settings:

~~~dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-public-publishable-key
# Optional when enabling MCP integration:
VITE_SUPABASE_PROJECT_ID=your-project-id
~~~

These values must refer to a Supabase project you control. The example study avoids a live AI classification call, but the frontend still constructs a Supabase client. **Never put a service-role key, Gemini key, or other server secret into a `VITE_` variable.** Classifier/service secrets belong in Supabase edge-function secrets. For live AI classification, set the server-side `GEMINI_API_KEY` to use Google's Gemini API directly; the default model is `gemini-3.5-flash-lite` and can be overridden with `GEMINI_MODEL`. While that model is busy, the function keeps retrying it and also asks `GEMINI_BACKUP_MODELS` (default `gemini-3.6-flash,gemini-3.8-flash`); the first answer wins and the response names the model that gave it. If only the recommendations fail, the scan is saved without them. Existing deployments can continue using `LOVABLE_API_KEY` as a fallback through the Lovable gateway. Deploying source changes to edge functions is a separate step from the frontend build.

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Tests cover coefficient synchronization, water balance, geometry constraints, paired identities, the spatial difference, async staleness, cost allocation, classification contracts, sensitivity, provenance, exports, replay and reopening. Passing tests establishes implementation consistency, **not empirical flood validation**. That is what the experiments are for:

```bash
npm run validate        # check every frozen experiment and compiled substrate without rewriting reports
npm run validate:routing # regenerate only routing experiment reports (writes outputs)
npm run validate:classification # regenerate only classification reports (writes outputs)
npm run substrate:check # check the compiled urban substrate
npm run experiment      # intentionally re-run and rewrite experiment reports
npm run validate:agriculture # regenerate only the agriculture reports (writes outputs)
npm run demos:fetch     # opt-in, needs network: re-freeze the demo data, then derive the agriculture series
```

See [implementation evidence and remaining gaps](counterfactual-instrument.md), [source ledger and validation protocol](validation-protocol.md), [calibration](absorption-calibration.md), and [prior delivery evidence](elevation-delivery.md).

## How we test the model

Eighteen experiments compare the model with analytic answers, with itself, with independent reference data and with reported outcomes (one, the synthetic diagnostic C4, has no frozen scenes yet). They run on frozen fixtures in CI, and every report states its question, inputs, result and limitations. Full list: [experiments/INDEX.md](../experiments/INDEX.md). One example, end to end:

| Step | Routed hotspots against reported street flooding |
|---|---|
| **Model question** | Do cells the routing engine ranks high in accumulation coincide with where people report street flooding, more than simply low ground does? |
| **Reference data** | NYC 311 "Street Flooding (SJ)" reports for three storms; USGS/Terrarium elevation; NLCD 2021 cover; NOAA Central Park rainfall. 208 study areas, 200 of them seeded random tiles |
| **Declared in advance** | Metric (AUC), baseline (low elevation), matching rule, development storms (Henri, Ida 2021) and a holdout storm (29 Sep 2023), all [preregistered](../experiments/PREREGISTRATION.md) and committed before any location was read |
| **Result** | Holdout: routed accumulation AUC 0.50 [0.45, 0.56]; low elevation 0.62 [0.56, 0.69] |
| **Error** | −0.12 [−0.19, −0.06] against the baseline (95% cluster bootstrap over areas) |
| **What changed** | Along the way, other experiments exposed real routing defects (pits, flats, a water "sponge", layers labelled as depth), which were fixed and re-measured. None of it made hotspots predictive, and nothing was tuned on the holdout. The result is shown beside every routed map, and the tripwire `routing.hotspots_indicate_flooding` is tripped |

Other results, briefly:

| Component | Compared with | Found |
|---|---|---|
| Classification | NLCD 2021; 24 repeats of one frame | 6.7 pp mean pervious disagreement; 29 pp run-to-run spread |
| Stored scores | the current scorer | 24 of 61 live rows stale (up to 15 points); now recomputed on read |
| Two water models | each other | 24.8 pp disagreement → 0 after unifying coefficients |
| Coefficients | NRCS curve numbers | no depth dependence; soil and roof wires tripped |
| Interventions | the model's own uncertainty | a 1,500 m² bioswale cuts routed runoff 0.18%, not 8%; target-sized plans do not survive classification error |
| Urban substrate | itself, recompiled under two clocks and a shuffled record order | 29 tiles byte-identical, 0 validation errors; moving one vertex 1 cm fails replay on that tile |

Negative results stay in the record. [REVISIONS](../experiments/REVISIONS.md) lists every change measurement caused and everything it did not fix.

## Research priorities

The next useful advance is **better independent evidence**, not a more confident map. These are open research directions, not promises that the current model already solves them:

1. **Establish surface-cover accuracy.** Expand independently labeled imagery and resolve the repeat instability in [C1](../experiments/classification/C1-nlcd-agreement/REPORT.md) and [C2](../experiments/classification/C2-repeat-stability/REPORT.md). Populate the frozen synthetic scenes for [C4](../experiments/classification/C4-synthetic-semantic-agreement/REPORT.md), keeping that diagnostic distinct from real-world accuracy.
2. **Earn hydrologic credibility.** Revisit the linear retention assumptions flagged by [H2](../experiments/hydrology/H2-curve-number-benchmark/REPORT.md), and resolve the analytic boundary failure in [R1](../experiments/routing/R1-synthetic-terrains/REPORT.md). Compare against observed quantities where available rather than interpreting flow accumulation as flood depth.
3. **Challenge the hazard proxy.** [R5](../experiments/routing/R5-311-association-holdout/REPORT.md) did not outperform a low-ground baseline. Add independent datasets and explicit acceptance criteria before considering any stronger spatial-risk claim.
4. **Make interventions defensible.** Source installation and maintenance costs, verify parcel eligibility and real interception effects, and repeat the uncertainty checks in [I1](../experiments/interventions/I1-bioswale-1500m2/REPORT.md) and [I3](../experiments/interventions/I3-classification-uncertainty/REPORT.md).

Changes to claims should follow the [preregistration](../experiments/PREREGISTRATION.md), [tripwires](../experiments/TRIPWIRES.md), and [revision record](../experiments/REVISIONS.md). A negative result is a useful result when it narrows what the instrument can honestly say.

## Contributing to the instrument

Contributions are welcome where they make the software **more useful or more falsifiable**. The most valuable areas are independently sourced surface-cover benchmarks, observed hydrology and drainage comparisons, traceable intervention costs, spatial eligibility, accessibility, performance, and repeatable real-browser acceptance tests.

For a research or model change, open an issue or pull request that states the question, the data's origin and licence, the comparison baseline, the acceptance metric, and the result that would disprove the claim. Preserve negative findings. Do not re-label synthetic examples as observations, retrofit thresholds after seeing a holdout, or change a shared physical coefficient without checking both water models.

Before proposing a change, run:

~~~bash
npm ci
npm test
npm run typecheck
npm run lint
npm run build
npm run validate
~~~

The validation command checks frozen experiments and the compiled urban substrate; the separate `npm run experiment` command **rewrites** reports and should be used intentionally. For technical context, read the [validation protocol](validation-protocol.md), [experiment index](../experiments/INDEX.md), [assumption tripwires](../experiments/TRIPWIRES.md), and [revision record](../experiments/REVISIONS.md).

## Scientific boundary

The score has **not been validated against observed flooding**. Routed accumulation was tested against reported street flooding on a held-out storm and **did not beat a low-elevation baseline**. Historical reconstruction is not direct measurement. Conceptual eligibility is not a site survey. Screening hydrology is not a flood forecast. These boundaries belong to the instrument, not its fine print.

*It is an argument about physics, not a forecast about politics.*

Built by [Vers3Dynamics](https://vers3dynamics.com). [MIT license](../LICENSE).
