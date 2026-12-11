# Which unknown moves the vineyard irrigation estimate most?

`agriculture/A3-irrigation-sensitivity` · Internal consistency: do the instrument's own parts agree? Says nothing about nature.

## Question

For full-replacement irrigation on the Kakheti block, how far does the seasonal estimate swing when each unobserved input moves across its stated range with the others held central: root-zone water, illustrative rainfall, and soil water at budbreak?

## Hypothesis

None. This is a descriptive measurement.

## Result

**DESCRIPTIVE (no hypothesis tested).** Across 8 complete seasons, assumed rainfall moves full-replacement irrigation most (median swing 72 mm) against a central estimate of 213 mm; soil water at budbreak barely matters (median swing 0 mm). The model is not calibrated against local rainfall or soil-water measurements.

- Root-zone water spans 78–270 mm because neither rooting depth nor water holding is observed; a soil pit or probe readings would narrow it most cheaply.
- Central rainfall is uncorrected NASA POWER reanalysis; the assumed 25% decrease/increase is a sensitivity exercise, not a local error estimate.
- In 1 of 8 seasons at least one factor moved irrigation the "wrong" way (a negative swing in the table): refilling at a threshold makes the response step-like, so a deeper root zone can end the season with one large refill. Medians use the size of the swing.
- Soil water at budbreak hardly matters here because April–May rain refills the profile in every season before demand rises; in a dry spring it would.

**Full-replacement irrigation by season, mm**

| season | central | swing: root zone water | swing: assumed rainfall | swing: soil water at budbreak |
|---|---|---|---|---|
| 2019 | 285 | 40 | 70 | 0 |
| 2020 | 288 | 41 | 70 | 0 |
| 2021 | 214 | 138 | 142 | -1 |
| 2022 | 219 | 53 | 74 | 0 |
| 2023 | 144 | 20 | 74 | 0 |
| 2024 | 142 | 24 | 68 | 70 |
| 2025 | 212 | 17 | 71 | 76 |
| 2026 | 72 | 109 | 142 | 0 |

## Headline findings (machine-readable)

| finding | value |
|---|---|
| seasons | 8 |
| centralIrrigationMedianMm | 213 |
| swingRootZoneMm | 41 |
| swingAssumedRainfallMm | 72 |
| swingInitialSoilWaterMm | 0 |
| dominantFactor | assumed rainfall |
| dominantNearlyTied | false |
| nonMonotonicSeasons | 1 |

## Calibration / validation boundary

None: a one-at-a-time sensitivity analysis of the model's own inputs.

## Conditions

- strategy: full replacement (refill at RAW)
- rootZoneWaterMm: 78–270 (central 155)
- rainScale: NASA POWER rainfall uncorrected as central; 0.75× and 1.25× are illustrative perturbations
- initialDepletion: 0–30 % of TAW (central 15 %)
- p: 0.45
- runoffCn: 85

## Limitations

- One-at-a-time swings miss interactions; the demonstration's scenarios move all inputs together.
- Rainfall perturbations are illustrative, not a measured reanalysis error or a probability range.
- The model ignores capillary rise, cover-crop water use and canopy size, any of which can matter as much as the factors tested.
- Says which unknown to measure first, not what the vines actually need.

## Reproduce

```bash
npm run experiment -- agriculture/A3-irrigation-sensitivity
```

Inputs are frozen fixtures; no network access is needed. Result hash `fnv1a64:874eb277dc32ba63`. CI re-runs this experiment and fails if the committed result no longer matches the code.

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
