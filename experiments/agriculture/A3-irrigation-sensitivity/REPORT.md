# Which unknown moves the vineyard irrigation estimate most?

`agriculture/A3-irrigation-sensitivity` · Internal consistency: do the instrument's own parts agree? Says nothing about nature.

## Question

For full-replacement irrigation on the Kakheti block, how far does the seasonal estimate swing when each unobserved input moves across its stated range with the others held central: root-zone water, reanalysis rain bias, and soil water at budbreak?

## Hypothesis

None. This is a descriptive measurement.

## Result

**DESCRIPTIVE (no hypothesis tested).** Across 8 complete seasons, rain bias and root zone water move full-replacement irrigation about equally (median swings 73 and 68 mm) against a central estimate of 178 mm; soil water at budbreak barely matters (median swing 0 mm). A rain gauge and a soil-water measurement at the block would narrow the estimate most.

- Root-zone water spans 78–270 mm because neither rooting depth nor water holding is observed; a soil pit or probe readings would narrow it most cheaply.
- The reanalysis gave 64 % of the Telavi gauge's rain over 4,980 paired days; a rain gauge at the block would remove that uncertainty.
- In 2 of 8 seasons at least one factor moved irrigation the "wrong" way (a negative swing in the table): refilling at a threshold makes the response step-like, so a deeper root zone can end the season with one large refill. Medians use the size of the swing.
- Soil water at budbreak hardly matters here because April–May rain refills the profile in every season before demand rises; in a dry spring it would.

**Full-replacement irrigation by season, mm**

| season | central | swing: root zone water | swing: rain bias | swing: soil water at budbreak |
|---|---|---|---|---|
| 2019 | 214 | 135 | 142 | 0 |
| 2020 | 214 | -26 | 74 | 0 |
| 2021 | 143 | 103 | 73 | 0 |
| 2022 | 220 | 14 | 5 | 0 |
| 2023 | 70 | 113 | 74 | 0 |
| 2024 | 141 | 23 | 72 | 0 |
| 2025 | 214 | 98 | -1 | 0 |
| 2026 | 0 | 38 | 72 | 0 |

## Headline findings (machine-readable)

| finding | value |
|---|---|
| seasons | 8 |
| centralIrrigationMedianMm | 178 |
| swingRootZoneMm | 68 |
| swingRainBiasMm | 73 |
| swingInitialSoilWaterMm | 0 |
| dominantFactor | rain bias |
| dominantNearlyTied | true |
| nonMonotonicSeasons | 2 |

## Calibration / validation boundary

None: a one-at-a-time sensitivity analysis of the model's own inputs.

## Conditions

- strategy: full replacement (refill at RAW)
- rootZoneWaterMm: 78–270 (central 155)
- rainScale: 1 to 1 ÷ gauge ratio (central halfway)
- initialDepletion: 0–30 % of TAW (central 15 %)
- p: 0.45
- runoffCn: 85

## Limitations

- One-at-a-time swings miss interactions; the demonstration's bracketing scenarios move all inputs together.
- The model ignores capillary rise, cover-crop water use and canopy size, any of which can matter as much as the factors tested.
- Says which unknown to measure first, not what the vines actually need.

## Reproduce

```bash
npm run experiment -- agriculture/A3-irrigation-sensitivity
```

Inputs are frozen fixtures; no network access is needed. Result hash `fnv1a64:ff5eee4d5e2024b9`. CI re-runs this experiment and fails if the committed result no longer matches the code.

| input | evidence | source | retrieved | content hash |
|---|---|---|---|---|
| agri/kakheti-series.json | measured (satellite field statistics) and reference (reanalysis weather) | Kakheti vineyard demonstration fixture: Sentinel-2 L2A field statistics, NASA POWER daily weather, Telavi GHCN-d rain check | 2026-12-11 | `fnv1a64:243c6d4eb19e92e0` |

| model component | version |
|---|---|
| score | `urban-absorption:fnv1a64:489acc5fd4bfe2ea` |
| bulkBudget | `land-budget-v1` |
| routing | `mannahatta-d8-local-v2` |
| assumptions | `2026-10-02.1` |
| substrateCompiler | `mannahatta-urban-substrate-compiler@1.0.0 (mannahatta-substrate/1)` |

Run at 2026-12-11T15:24:14.000Z from commit `2bb557f` with uncommitted changes (the commit that adds this report contains them) on Node v24.24.0.
