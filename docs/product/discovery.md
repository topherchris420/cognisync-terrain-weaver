# Discovery: what exists, who else does it, where to start

## 1. Audit of the current product

### What the repository is (evidence)

- **Stack.** React 18, Vite 5, TypeScript, MapLibre GL 5, Tailwind and shadcn/ui,
  Supabase (auth, storage, the `analyze-terrain` edge function), Vitest, deployed
  as a static SPA on Vercel. Package version 0.5.0.
- **Core loop.** Search or pan to a place → AI classifies the satellite frame into
  five surface classes → code computes a retention score → the user routes a
  one-hour storm over Terrarium elevation (D8 with fill-and-spill) → draws
  interventions → re-runs the same sealed storm → exports evidence JSON that can
  be replayed byte for byte.
- **Scientific discipline.** Fifteen frozen experiments run in CI
  (`npm run validate`), with preregistration, tripwires and a revisions record.
  Negative results are kept and shown in the interface.
- **Baseline quality on this branch's starting commit (`d4a4b7f`).** 97 test files
  and 731 tests passing; lint 0 errors and 12 warnings; typecheck clean; all
  experiments reproduce; build succeeds. The Analyze chunk is 785 kB
  (224.5 kB gzip) and MapLibre is 1,053.5 kB.

### What the live app is like (evidence, from <https://phaseroot.vercel.app/>, December 2026)

![Live app before this branch](screenshots/before-live-desktop.jpg)

- A well-made, map-first workstation with a historical timeline and an example
  study. The first screen asks "Could this place absorb more rain?" and offers
  search, an example and a scan.
- **Time to first insight.** Reaching a NOW/POSSIBLE comparison takes a scan
  (needs the AI service) or the example, then several tabs: Overview, Storm,
  Mitigation, rerun, Compare. A newcomer meets a professional instrument before
  meeting a reason to care.
- **Single domain.** Everything is urban stormwater in New York framing. There
  is nothing yet for agriculture, restoration or non-urban land.

### Strengths worth keeping (evidence)

1. A provenance and evidence-status vocabulary already exists
   (`src/lib/evidence/status.ts`): measured, reported, reference, inferred,
   modeled, assumed, reconstructed, counterfactual, illustrative.
2. Reproducibility is unusually strong. Sealed storms, hashed substrates and
   replayable experiments are rare in this market.
3. A public culture of reporting failures (R5, C2, H2) is a trust asset with
   scientific buyers.

### Weaknesses that matter commercially (evidence)

1. **The classifier is unstable.** It shows a 29 pp spread across 24 repeats
   ([C2](../../experiments/classification/C2-repeat-stability/REPORT.md)). Any
   paid urban product built on it inherits that.
2. **Routing does not locate flooding** better than low ground
   ([R5](../../experiments/routing/R5-311-association-holdout/REPORT.md)), so
   flood-risk positioning is off the table.
3. **Costs in the workstation are unsourced** ($45–180/m²). The demonstrations
   use published ranges instead (see [demonstrations.md](demonstrations.md)).
   The workstation's $65/m² bioswale and $150/m² permeable pavement sit at or
   below the low end of the published ranges found. This is documented, not
   silently changed.
4. **Large bundles** slow first load on mobile (MapLibre plus the Analyze chunk).

## 2. Competitive landscape

All rows are **evidence** from public pages retrieved in December 2026. Prices
change; treat them as anchors, not quotes.

### Urban green infrastructure and stormwater

| Product | What it does | Price / access | Relevance |
|---|---|---|---|
| [EPA National Stormwater Calculator](https://www.epa.gov/nrmrl/wswrd/wq/models/swc/) | Site runoff with low-impact-development controls and a regionalised cost module. Web app v3.4.0 (August 2022); desktop version no longer supported. | Free | The default free tool for planners. EPA says its cost estimates are for comparing controls with one another, not absolute budgets ([2016 methodology report](https://pasteur.epa.gov/uploads/10.23719/1510483/documents/Final%20Methodology%20and%20Results%20Report_Delivered08192016_Final_Feb_21_18-Edit.pdf)). Mannahatta cannot win on "free calculator"; it can win on place, imagery and reproducible evidence. |
| [i-Tree Hydro](https://www.itreetools.org/tools/hydro) (USDA Forest Service) | Vegetation-specific urban hydrology for land-cover scenarios. | Free; GUI development inactive, superseded by HydroPlus | Shows demand for tree-hydrology scenarios and the gap left by stalled public tools. |
| Consultancies (engineering firms) | Feasibility studies, drainage surveys | Project fees | The real competitor for municipal budgets. Mannahatta is a screening step before them, not a replacement. |

### Agricultural satellite monitoring

| Product | What it does | Price / access | Relevance |
|---|---|---|---|
| EOSDA Crop Monitoring | Field-level indices (NDVI, NDMI and others), weather, scouting | Not published by the vendor (G2 and Capterra say "contact vendor"). An AWS Marketplace listing, seen in search results, shows Professional tiers of $6,850 for 10,000 ha (about $0.69/ha), $13,500 for 20,000 ha and $26,600 for 30,000 ha. The Essential plan covers up to 1,000 ha ([user guide](https://eos.com/user-guide/crop-monitoring/account-and-pricing/)) | Sets the price anchor for commodity index maps, under $1/ha/year at scale. |
| OneSoil | Sentinel-2 NDVI at 10 m, field boundaries, scouting app | Free tier with the last cloud-free image per field and no limit on fields ([freemium announcement](https://blog.onesoil.ai/en/onesoil-mob-app-is-moving-to-freemium)); more in the paid tier. An older app-store listing describes six months of free history, so check current terms ([FAO Agritech Observatory](https://agritechobservatory.review.fao.org/es/onesoil-scouting)) | A single NDVI map is free. Charging for "an NDVI map" is not viable. |
| Wago (WineEO project) | Vineyard water balance from Sentinel-2, in-situ and weather data; daily irrigation advice; super-resolution to 2.5 m ([ESA EO4Society](https://eo4society.esa.int/2021/10/06/irrigation-scheduling-for-viticulture-using-sentinel-2/)) | Commercial, not published | The closest vineyard competitor. Validates the job (irrigation timing) and shows the bar: in-situ data and sub-row resolution. |
| [VinoSAT](https://business.esa.int/projects/vinosat) (ESA-funded) | Sentinel-2 processing for water and nutrient stress and harvest timing | Not published | Same job. Search results also report an Italian study of a rainfed Vermentino vineyard in which vegetation indices did not detect the onset of water stress. The paper has not been read for this note; confirm it before citing. |

### Restoration

| Product | What it does | Price / access | Relevance |
|---|---|---|---|
| Restor (ETH Zürich Crowther Lab, with Google) | Map-based platform to plan and monitor restoration sites, with imagery to 50 cm | Free; does not verify projects ([Mongabay 2021](https://news.mongabay.com/2021/07/global-restoration-now-has-an-online-meeting-point/)) | Owns the "list and monitor a site" job. The gap Mannahatta could fill is **comparing strategies before acting**, with explicit uncertainty. |

### What the landscape says (hypothesis drawn from the evidence above)

- Index maps are a commodity, and free tiers exist. Value has to come from
  **interpretation with honesty**: why this change is unusual for this field,
  what it cannot tell you, and what to check next.
- Vineyard competitors already sell irrigation advice, but none of the public
  pages found states a validation result or false-alarm rate. Mannahatta's open experiments and
  stated limits are a differentiator only if buyers value them. **Test this in
  interviews.**
- Restoration tools monitor; few help **choose** between strategies before money
  is spent.

## 3. Segments, pain points and workflows

None of this has been tested with users. Each line is a **hypothesis** to check
in interviews ([commercial.md §6](commercial.md#6-interview-guide)).

| Segment | Pain point (hypothesis) | Current workflow (hypothesis) | Mannahatta fit |
|---|---|---|---|
| **Small and mid wine estates (5–200 ha), Georgia, Mediterranean, California** | Can't walk every block weekly; irrigation timing decided by habit or a single probe; erosion on slopes noticed late | Walk, look, irrigate on schedule; free NDVI app occasionally; agronomist visits | Vineyard demonstration: field-history alerts, water balance timing, erosion ratios by inter-row choice |
| **Agronomists and viticulture consultants** | Many clients and little time; need defensible, explainable notes | Mix of satellite apps, spreadsheets, site visits | Reproducible reports per block; honest uncertainty they can stand behind |
| **Municipal green-infrastructure and sustainability teams** | Too many candidate sites to study; need to triage before paying engineers | GIS screening, EPA calculator, consultants | Parking-lot demonstration and the urban workstation as a screening step |
| **Restoration NGOs and land trusts** | Funders ask which approach and why; little money for studies | Expert judgement, Restor listing, field trials | Restoration demonstration: strategy comparison with stated assumptions |
| **Researchers and students** | Need transparent, citable, replayable methods | Custom scripts, GEE notebooks | Open code, frozen experiments, replay |

### Willingness to pay (hypotheses only)

- Wine estates already pay for agronomists and probes. A season of block-level
  monitoring that saves one unnecessary irrigation round or catches one problem
  block might justify tens to low hundreds of euros per estate. **Unknown;
  must be tested.**
- Municipal teams pay consultants for feasibility. A screening report that cuts
  the shortlist could be worth a fraction of one study. **Unknown.**
- Researchers rarely pay; their value is credibility and contributions.

## 4. Prioritisation

Scores are **assumptions** made for ordering work, not measurements. Reach is
the number of plausible early users we can contact. Confidence is how much of
the chain from data to decision is already evidenced.

| Opportunity | Reach | Decision value | Confidence | Effort | Order |
|---|---|---|---|---|---|
| One-minute guided demonstrations (built) | High | Medium | High: real data, tested models | Done | 1 |
| Vineyard monitoring for a pilot cohort | Medium | High | Medium: data pipeline proven on one block; alert rate needs calibration | Medium | 2 |
| Urban GI site screening reports | Medium | Medium | Medium-low: costs sourced, but classifier instability and no infiltration data | Medium | 3 |
| Restoration strategy comparison on real sites | Low-medium | Medium | Low: illustrative slope only; cover recovery is assumed | Medium | 4 |
| Disease or pest alerts | — | — | **None**: the signal cannot diagnose disease | — | Not pursued |

The first two rows share infrastructure (Sentinel-2 pipeline, evidence stamps,
reports), so pursuing both costs little more than one.
