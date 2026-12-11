# How well do conventional detectors find a known canopy decline at a matched false-alarm rate?

`agriculture/A2-change-detector-baselines` · Synthetic diagnostic benchmark: agreement with known ground truth in rendered scenes. Says nothing about accuracy on real imagery.

## Question

On synthetic vineyard NDVI series with Sentinel-2-like revisits, cloud gaps and noise, how often do a lower CUSUM on seasonal residuals and a Pettitt test locate a persistent drop in seasonal amplitude, when both are held to the same false-alarm rate on independent stable series?

## Hypothesis

At a 10 % false-alarm rate set on independent stable series, the lower CUSUM detects at least 80 % of 0.12 NDVI amplitude declines after they happen.

## Result

**SUPPORTED.** At a 10.5 % false-alarm rate, lower CUSUM found 94.5 % of 0.12 declines (median 65 days late); halving the decline to 0.06 cut detection to 55 %. This is the baseline a new detector must beat on synthetic data; it says nothing about real fields.

- Thresholds were set on stable series that never enter the evaluation, so the false-alarm rate is measured, not assumed.
- A small decline (0.06) is found far less often and much later; a season of monitoring is often not enough.
- Pettitt locates a single break after the fact; CUSUM alarms online. They answer different questions, so neither number replaces the other.

**Detectors at a matched false-alarm rate**

| amplitude change | detector | threshold | detection | false alarms | misplaced | median delay, days |
|---|---|---|---|---|---|---|
| -0.12 | cusum | 22.24 | 0.945 | 0.105 | 0.045 | 65 |
| -0.12 | pettitt | 829.1 | 0.935 | 0.1 | 0.01 | — |
| -0.06 | cusum | 22.24 | 0.55 | 0.105 | 0.045 | 349 |
| -0.06 | pettitt | 829.1 | 0.475 | 0.1 | 0.035 | — |

## Headline findings (machine-readable)

| finding | value |
|---|---|
| cusumDetection | 0.945 |
| cusumFalseAlarm | 0.105 |
| cusumMedianDelayDays | 65 |
| cusumThresholdSigma | 22.24 |
| pettittDetection | 0.935 |
| pettittFalseAlarm | 0.1 |
| cusumDetectionHalfDecline | 0.55 |
| pettittDetectionHalfDecline | 0.475 |
| cusumMedianDelayHalfDeclineDays | 349 |

## Calibration / validation boundary

Thresholds set on calibration seeds only; detection and false alarms counted on disjoint fresh seeds.

## Conditions

- seriesPerSet: 200
- calibrationSeries: 200
- targetFalseAlarmRate: 0.1
- historyYears: 3
- changeAtDay: 1640
- amplitudeDeltas: -0.12, -0.06
- cusumK: 0.5
- monitoredDoy: 121–273
- revisitDays: 5
- noiseSd: 0.03
- interannualSd: 0.03

## Limitations

- Synthetic series know nothing about real management events, phenology shifts or a baseline that drifts as a vineyard matures (see A1).
- Detection here means finding a persistent amplitude drop; it says nothing about what caused it.
- These numbers are the bar any new detector, DRR included, must clear on the same series at the same false-alarm rate before a performance claim. They are not a claim about real fields.
- Not preregistered: the 80 % target was written after an exploratory run of this same benchmark, so the verdict confirms a known result rather than testing a prediction.

## Reproduce

```bash
npm run experiment -- agriculture/A2-change-detector-baselines
```

Inputs are frozen fixtures; no network access is needed. Result hash `fnv1a64:27dac6873ada0da1`. CI re-runs this experiment and fails if the committed result no longer matches the code.

| input | evidence | source | retrieved | content hash |
|---|---|---|---|---|
| (none: analytic or built-in inputs) | | | | |

| model component | version |
|---|---|
| score | `urban-absorption:fnv1a64:489acc5fd4bfe2ea` |
| bulkBudget | `land-budget-v1` |
| routing | `mannahatta-d8-local-v2` |
| assumptions | `2026-10-02.1` |
| substrateCompiler | `mannahatta-urban-substrate-compiler@1.0.0 (mannahatta-substrate/1)` |

Run at 2026-12-11T15:24:14.000Z from commit `2bb557f` with uncommitted changes (the commit that adds this report contains them) on Node v24.24.0.
