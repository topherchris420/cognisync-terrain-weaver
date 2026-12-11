# Mannahatta Agriculture (exploratory)

Status: **exploratory**. One real vineyard block, eight seasons, no field
records, and no grower involved. Nothing here is validated against what
happened in the vines.

## Purpose

Help a small or mid-sized farm, starting with vineyards, answer three
recurring questions from free public data:

1. **Is this block behaving unusually for itself this season?** If so, where should
   someone walk first?
2. **How much can assumptions change a seasonal water model?** This is an
   illustration, not a site-calibrated irrigation estimate.
3. **What would a change in inter-row management do to soil loss?**

## Four kinds of statement, kept apart

| Kind | Example in the product | Stamp |
|---|---|---|
| **Satellite observation** | "Field median NDVI on 24 July was 0.59" | satellite |
| **Estimate** (model output) | "Rainfed vines short of water from about 20 July" | model |
| **Hypothetical intervention** | "Permanent grass cover: soil loss about a tenth of bare, tilled rows (central C 0.04 vs 0.45)" | hypothetical |
| **Validated finding** | None yet. The validation level is shown as "Unvalidated" on every page. | — |

**Vegetation stress is not disease.** A low NDVI or NDMI reading is described as
lower than the field's usual range. Possible causes are listed together
(water stress, hedging, mowing, hail, harvest, pests or disease), and the
next step is always a field visit or a measurement, never a treatment. The
alert type cannot express "high" confidence (`src/lib/agri/seasonal.ts`).

## Data feasibility (evidence, from building the Kakheti fixture)

| Source | Used? | What we found |
|---|---|---|
| **Sentinel-2 L2A** (Element 84 Earth Search STAC, COGs) | Yes, 2019–2026 | 288 scenes listed and 234 measured. Earth Search had already applied the baseline 04.00 offset to 223 scenes (`earthsearch:boa_offset_applied: true`) while still advertising the −0.1 offset in `raster:bands`. Applying it again would bias every index. The fixture records which path each scene took, and a radiometry guard excludes 4 scenes whose clear pixels are not physically plausible. |
| **Landsat 8/9** | Not yet | Would extend history before 2017 and add thermal bands. At 30 m it mixes even more inter-row signal into each pixel. Planned only once a pilot needs longer baselines. |
| **Copernicus DEM GLO-30** | Not available here | The public GLO-30 release omits the N41 E045 tile. GLO-90 exists. The fixture uses SRTM via AWS Terrain Tiles (Terrarium, zoom 12, ~28 m), and the page says slopes on short steep sections are underestimated. |
| **SoilGrids 2.0** | Yes | 0–30 cm texture, thickness-weighted: clay loam, 35 % clay, with a very wide 5–95 % range. HSG C under HYSOGs250m rules (Ross et al. 2018). A 250 m prediction, not a survey. |
| **Weather** | NASA POWER daily (MERRA-2) | Open-Meteo returned its daily limit (HTTP 429) during the build, so NASA POWER was used. Its cell is at 1,293 m against the field's 681 m: temperatures were lapse-rate shifted (6.5 °C/km), and ET₀ uses Hargreaves (FAO-56 eq. 52). Rainfall is uncorrected reanalysis and is not a measurement at the vineyard. No local gauge data or gauge-derived correction is included. |
| **OpenStreetMap** | Field boundary | Way 1053288841, `landuse=vineyard`, 41.3 ha. Volunteer-mapped; not checked on the ground. |

**Feasibility conclusion (evidence).** For one block, a defensible season
summary can be built from free data with no account. The binding constraints
are the 10–20 m pixel, unverified site rainfall, and the absence of on-farm
data, not access to an open reanalysis. The public fixture does not distribute
non-U.S. station observations or derived aggregates from the [NOAA GHCN-Daily
Climate Data Online product](https://www.ncei.noaa.gov/pub/data/cdo/documentation/GHCND_documentation.pdf#page=1).

## Methods (all in `src/lib/agri/`, all unit-tested)

| Module | What it does | Key source |
|---|---|---|
| `spectral.ts` | NDVI (B08, B04), NDMI (B8A, B11), NDRE; scale and offset handling; 8-bit index codec (0 = masked, 1–255 over −0.2…1.0) | Gao 1996 (NDMI); ESA processing-baseline notes |
| `projection.ts` | WGS84 ↔ UTM (Krüger series), Web Mercator | Karney 2011; tested against known points |
| `terrain.ts` | Horn slope and aspect | Horn 1981 |
| `soil.ts` | USDA texture triangle; hydrologic soil group rules | USDA; Ross et al. 2018 |
| `runoff.ts` | TR-55 curve number runoff, Ia = 0.2S and 0.05S | USDA NRCS 1986; Hawkins et al. 2002 |
| `erosion.ts` | RUSLE cover (C) and support practice (P), shown only as ratios | Wischmeier & Smith 1978; vineyard C 0.012–0.597 (Biddoccu et al. 2020) |
| `seasonal.ts` | Field's own usual range (leave-one-year-out, ±16 days, p10–p90), robust z, alert rules | — |
| `water.ts` | FAO-56 daily root-zone water balance (eqs. 83–85), Kc 0.30/0.70/0.45, p = 0.45, three illustrative irrigation policies and scenarios | FAO-56 Tables 12, 19, 22 |
| `changepoint.ts` | Lower CUSUM and Pettitt on synthetic double-logistic seasons at a matched false-alarm rate | Page 1954; Pettitt 1979 |
| `gi.ts`, `restoration.ts` | Green-infrastructure capture and cost; restoration strategy comparison | TR-55; published unit costs; Handbook 537 |

### Root-zone water balance

- TAW = (θFC − θWP) × Zr. FAO-56 Table 19 has no clay-loam row, so 130–180 mm
  per metre is taken from the loam and silty-clay-loam rows. Zr is 0.6–1.5 m
  (Table 22 gives 1.0–2.0 m for wine grapes; young or shallow-soil vines are
  shallower).
- RAW = p × TAW, with p = 0.45. Ks falls linearly once depletion passes RAW.
  TR-55 runoff is computed daily with CN 85 (row crops, straight row, good, HSG C).
  Deep drainage takes the excess when the profile is full.
- **Scenarios are illustrative, not a confidence interval.** Wettest: TAW
  270 mm, starting full, 1.25× NASA POWER rain. Central: 155 mm, 15 % depleted at
  1 April, uncorrected NASA POWER rain. Driest: 78 mm, 30 % depleted, 0.75× rain.
  The ±25 % perturbation is hypothetical, not a measured rainfall error.
- Policies: rainfed; regulated deficit (half of demand once RAW is used, the
  modeled share only); full replacement (refill at RAW). None is a recommendation.

Tests check mass balance to within a millionth of a millimetre under every policy, the stress onset
date, that refill never stresses, and that rain above demand can still need
irrigation when it falls in the wrong months.

## Experiments in the validation harness (`npm run validate:agriculture`)

| ID | Tier | Verdict | What it shows |
|---|---|---|---|
| [A1](../../experiments/agriculture/A1-kakheti-alert-rate/REPORT.md) | Internal consistency | Descriptive | Alerts in 4 of 8 seasons (9 alerts); 6 fall mostly in modelled rainfed shortage. Summer NDVI tended upward (ρ = 0.62, n = 8, below the 5 % critical value of 0.74), so early seasons may look low against later ones. **Too frequent to send to a grower uncalibrated.** |
| [A2](../../experiments/agriculture/A2-change-detector-baselines/REPORT.md) | Synthetic diagnostic | Supported | At a 10.5 % false-alarm rate, lower CUSUM finds 94.5 % of 0.12 NDVI amplitude declines (median 65 days late); at 0.06 only 55 %. Pettitt is similar. Not preregistered; says nothing about real fields. This is the **baseline any new detector, DRR included, must beat**. |
| [A3](../../experiments/agriculture/A3-irrigation-sensitivity/REPORT.md) | Descriptive | Descriptive | The uncalibrated central model gives a 213 mm median across eight seasons. The ±25 % rainfall sensitivity moves full-replacement irrigation by a median 72 mm, versus 41 mm for root-zone water and 0 mm for soil water at budbreak. These are scenario outputs, not site guidance. |

All 15 pre-existing experiments still reproduce with unchanged verdicts.

## Known scientific limits

1. **Pixel mixing.** A 10 m pixel (20 m for NDMI) holds vine rows, bare soil and
   inter-row cover. Mowing or tillage can move the signal as much as vine stress.
2. **No ground truth.** Alert precision and recall are unknown, and so is the timing
   error of the water balance.
3. **Uncalibrated weather.** NASA POWER is a coarse-grid reanalysis with no
   local gauge check. Reference ET is temperature-only.
4. **Soil and roots are guesses.** Neither root depth nor available soil water
   was measured for this block.
5. **Erosion as ratios only.** No local rainfall erosivity (R) or measured C,
   so no tonnes per hectare.
6. **Trend in the baseline.** A maturing vineyard or a management change makes
   early seasons look anomalous against a leave-one-year-out baseline.
7. **One block.** Nothing generalises yet.

## Validation plan (proposed; needs a pilot partner)

| Question | Data needed | Metric | Pass mark set before looking |
|---|---|---|---|
| Do alerts point to something a grower would want to know? | Weekly scouting log with locations and causes for 1–3 seasons, 5+ blocks | Alert precision and recall against logged events, by cause | Precision ≥ 0.5 at ≤ 1 alert per block per month (proposed) |
| Is modelled shortage timing right? | Soil-moisture probes or stem water potential, 2+ blocks | Error in days to first stress | Median error ≤ 10 days (proposed) |
| Is the irrigation estimate useful? | Metered irrigation and the grower's target | Ratio of estimate to applied water | Within the bracketing range in ≥ 80 % of block-seasons (proposed) |
| Does a trend-aware baseline cut false alerts? | Same scouting log | Alerts per season at equal recall | Fewer alerts than A1's rule |

Each would be written as a preregistered experiment (spec frozen before data
is seen) in `experiments/agriculture/`, with the grower's data kept private
and only aggregate results published, subject to their consent.

## What it would take to go from demonstration to pilot

1. A per-block onboarding path: draw or import a boundary, then fetch and freeze
   that block's history (the fixture script, generalised, run server-side).
2. A local gauge check with clear rights, or a grower's gauge with consent.
3. Season reports (PDF) built from the same evidence stamps.
4. A private store for growers' scouting logs, with consent and deletion.
