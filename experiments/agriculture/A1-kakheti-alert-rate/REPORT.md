# How often does the vineyard alert fire on a real field, and does it line up with modelled water shortage?

`agriculture/A1-kakheti-alert-rate` · Internal consistency: do the instrument's own parts agree? Says nothing about nature.

## Question

On eight seasons of Sentinel-2 field statistics for one Kakheti vineyard block, how many seasons trigger the canopy or canopy-water alert, and how many alerts fall in periods the rainfed water balance marks as short of water?

## Hypothesis

None. This is a descriptive measurement.

## Result

**DESCRIPTIVE (no hypothesis tested).** The alert fired in 4 of 8 seasons (9 alerts); 6 of them fall mostly in modelled rainfed water shortage. Summer NDVI tended upward (Spearman ρ 0.62 over 8 seasons, too few to call a trend), which would make early seasons look low against the field's own baseline. Without field records the alert cannot be scored.

- An alert in 4 of 8 seasons is too frequent to send to a grower without calibration against their own records.
- June–August median NDVI went from 0.49 in 2019 to 0.59 in 2026. With 8 seasons a Spearman ρ of 0.62 is below the two-sided 5 % critical value (about 0.74 for n = 8), so this is a tendency, not an established trend. If real, a maturing vineyard or a change in inter-row management would both cause it, and a leave-one-year-out baseline would flag the early seasons; a trend-aware baseline is the obvious next experiment.
- 6 of 9 alerts sit mostly in days the central rainfed water balance marks as short of easily available water. The rest coincide with a root zone the model considers adequately supplied, where management or other causes are at least as plausible. Both readings share the same reanalysis weather.
- 4 scenes were set aside by the radiometry check; 223 needed the Earth Search offset handled as already applied.

**Per season**

| season | clear scenes | Jun–Aug median NDVI | NDVI alerts | NDMI alerts | alert spans | alerts in modelled shortage | rainfed short days (central) | first short day |
|---|---|---|---|---|---|---|---|---|
| 2019 | 30 | 0.492 | 1 | 1 | NDVI 07-26→08-10; NDMI 07-26→08-10 | 2 | 114 | 2019-07-06 |
| 2020 | 26 | 0.454 | 1 | 1 | NDVI 06-25→07-25; NDMI 06-25→07-25 | 2 | 135 | 2020-06-15 |
| 2021 | 28 | 0.64 | 0 | 0 | – | 0 | 96 | 2021-06-27 |
| 2022 | 26 | 0.554 | 1 | 1 | NDVI 08-24→09-28; NDMI 08-29→09-28 | 2 | 101 | 2022-07-19 |
| 2023 | 25 | 0.622 | 0 | 0 | – | 0 | 73 | 2023-07-29 |
| 2024 | 28 | 0.66 | 0 | 0 | – | 0 | 102 | 2024-07-12 |
| 2025 | 36 | 0.644 | 0 | 0 | – | 0 | 112 | 2025-07-08 |
| 2026 | 35 | 0.589 | 1 | 2 | NDVI 05-17→06-29; NDMI 05-17→05-20; NDMI 06-19→06-29 | 0 | 54 | 2026-08-08 |

## Headline findings (machine-readable)

| finding | value |
|---|---|
| seasons | 8 |
| seasonsWithAlert | 4 |
| alerts | 9 |
| ndviAlerts | 4 |
| ndmiAlerts | 5 |
| alertsOverlappingModelledShortage | 6 |
| measuredScenes | 234 |
| excludedScenes | 4 |
| summerNdviTrendSpearman | 0.619 |
| summerNdviFirstSeason | 0.492 |
| summerNdviLastSeason | 0.589 |

## Calibration / validation boundary

None. No field observations exist for this block, so no alert can be scored as right or wrong.

## Conditions

- site: OSM way 1053288841, near Tsinandali, Kakheti
- seasons: 2019–2026
- alertRule: two consecutive clear observations May–September below the leave-one-year-out p10 and ≤ −1.5 robust z
- waterScenario: central rainfed FAO-56 root-zone balance using uncorrected NASA POWER rainfall
- overlapRule: an alert overlaps when Ks < 1 on at least half of its days

## Limitations

- No ground truth: precision and recall of the alert are unknown, and this experiment cannot estimate them.
- Agreement with the water balance is agreement between two parts of the instrument, which share the same reanalysis weather. It is not evidence that either is right.
- A 10 m pixel mixes vines, inter-row soil and cover; management (mowing, tillage, hedging) moves the signal as much as stress does.
- The block's outline and land use come from OpenStreetMap and were not checked on the ground.

## Reproduce

```bash
npm run experiment -- agriculture/A1-kakheti-alert-rate
```

Inputs are frozen fixtures; no network access is needed. Result hash `fnv1a64:2cd8968947e379bd`. CI re-runs this experiment and fails if the committed result no longer matches the code.

| input | evidence | source | retrieved | content hash |
|---|---|---|---|---|
| agri/kakheti-series.json | measured (satellite field statistics) and reference (reanalysis weather) | Kakheti vineyard demonstration fixture: Sentinel-2 L2A field statistics, NASA POWER daily reanalysis weather | 2026-12-11 | `fnv1a64:a27783748e69dc32` |

| model component | version |
|---|---|
| score | `urban-absorption:fnv1a64:489acc5fd4bfe2ea` |
| bulkBudget | `land-budget-v1` |
| routing | `mannahatta-d8-local-v2` |
| assumptions | `2026-10-02.1` |
| substrateCompiler | `mannahatta-urban-substrate-compiler@1.0.0 (mannahatta-substrate/1)` |

Run at 2026-12-11T15:37:08.013Z from commit `ef9a8fe` with uncommitted changes (the commit that adds this report contains them) on Node v24.24.0.
