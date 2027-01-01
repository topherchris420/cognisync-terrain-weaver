# Sibling technologies: integrate or not?

The rule applied: **integrate only where a user would make a better decision
because of it**, and only on evidence that it works. Belonging to the same lab
is not a reason.

All four repositories were cloned and read on 2026-12-11. Commit hashes are
given so these findings can be rechecked.

## Summary

| Technology | Decision | Why |
|---|---|---|
| **DRR** (Dynamic Resonance Rooting) | **Do not integrate now** | Its own preregistered structural-change benchmark is *not supported*, and it needs regularly sampled signals, which cloudy satellite series are not. A conventional baseline now exists for it to beat (A2). |
| **AgriBioSecure** (cropguard-nexus) | **Do not integrate** | A UI prototype with hard-coded pathogen alerts and no models. Integrating it would break the rule that vegetation stress is never presented as disease. |
| **Anna** (R.A.I.N. DataMatrix Engine) | **Later, small** | Cited-passage retrieval could back the methods panels with quoted sources. Needs hosting and a curated corpus; no user value until reports exist. |
| **R.A.I.N. ATLAS** | **Later, interoperability only** | Its evidence ledger overlaps the existing validation harness. A shared export format may help researchers; merging the systems would not help growers. |

## DRR: Dynamic Resonance Rooting

`topherchris420/dynamic-resonance-rooting` at `eb68fd8` (2026-12-10), MIT.

**What it is (evidence, from its README).** It finds dominant frequencies in two or more
**regularly sampled** signals, measures how steady each rhythm is ("resonance
depth") and tests which signal leads which.

**Its own external test (evidence,
`results/expected/qbo_structural_change_benchmark.md`).** This was preregistered on
NOAA equatorial stratospheric wind (QBO). Claim status: **not supported**.

| Model | Holdout false-alarm rate (tolerance 0.05) | Disruptions hit |
|---|---|---|
| Full DRR | 0.272 | 1 of 2 |
| VAR residual (conventional) | 0.072 | 1 of 2 |
| Rolling volatility | 0.572 | 2 of 2 |
| Unique full-DRR detections | none (bootstrap 0–0) | — |

**Fit to Mannahatta (assessment).**

- Sentinel-2 field series are **irregular**. At the Kakheti block, May–September
  observations with at least 80 % of the field clear are usually 5 days apart.
  In every season, though, the longest gap is 15 to 40 days (computed from the
  frozen fixture). DRR's spectral steps assume regular sampling, and resampling
  to a grid would invent data in exactly the gaps that matter.
- The user's question ("is this block unusual for itself?") is answered by a
  seasonal baseline plus a change detector. The A2 experiment now gives
  CUSUM and Pettitt figures at a matched false-alarm rate on synthetic seasons.
- **Conditions for reconsidering** (matching the brief): a preregistered
  experiment in this harness where DRR beats lower CUSUM **at the same
  false-alarm rate** on the A2 synthetic series, then on held-out real fields
  with independent records of events. Until then, no DRR result appears in the product.
- **One exception, added 2027-01-01 and open to reversal:** the experimental
  [futures lab](../futures-lab.md) has a pattern bench that borrows DRR's
  whitened lead–lag and circular-shift test on three regular daily records. It is
  exploratory, sits beside a simple baseline and made-up controls, and feeds no
  number anywhere. DRR's "depth" is not used. The decision above is unchanged for
  the brief, the studio and the drainage study.

## AgriBioSecure (cropguard-nexus)

`topherchris420/cropguard-nexus` at `f1dcb64` (2025-08-14).

**What the README claims.** "Multi-sensor fusion", "autonomous anomaly
recognition", pathogen surveillance "with high accuracy", and automated
countermeasures. It also shows a Python badge and an MIT badge.

**What the code is (evidence).**

- A React and shadcn/ui single-page app. **No Python files.** No data fetching
  in `src/`. **No LICENSE file** despite the MIT badge.
- `src/components/dashboard/AlertPanel.tsx` hard-codes alerts such as
  "Pathogen Detection - Sector D-1" with "confidence: 94".

**Decision.** Do not integrate any part of it. Showing hard-coded pathogen
alerts beside real satellite data would present invented diagnoses as
findings. If biosecurity becomes a product direction, it should start from
validated sources (e.g. official pest reports or lab results) and not from this
code. The missing LICENSE should be fixed in that repository before anyone
reuses it. **Decision needed: Christopher.**

## Anna (R.A.I.N. DataMatrix Engine)

`topherchris420/anna` at `dd2dfd1` (2026-12-10), CC0-1.0.

**What it is (evidence).** Plain-English search over papers, standards, code and
vendor documentation, combining BM25 and vector retrieval (Reciprocal Rank Fusion)
and showing the exact passages behind each citation. Self-hostable, Python 3.10+.

**Possible user value (hypothesis).** In a season report, an agronomist could click
"why Kc 0.70?" and see the FAO-56 passage quoted. That supports the "how reliable
is this?" step with sources rather than assertions.

**Why not now.** It needs a hosted service (Python, Elasticsearch or an
alternative) and a licensed, curated corpus. The demonstrations already
cite their sources statically. Revisit when season reports exist and users
ask for deeper sourcing.

## R.A.I.N. ATLAS

`topherchris420/rain-atlas` at `52fe533` (2026-11-27), MIT, v0.1.0.

**What it is (evidence).** A local-first research workbench that runs
experiments through versioned "skills", records evidence in a verifiable ledger
and builds independent challenges into the workflow.

**Overlap.** Mannahatta already has a frozen, hash-checked experiment harness
(`npm run validate`) with preregistration and tripwires. Two ledgers would
duplicate work.

**Possible value (hypothesis).** A shared export (experiment spec, inputs with
hashes, result, verdict) would let researchers challenge a Mannahatta finding
from ATLAS. That is a researcher feature, not a grower or planner one, so it
sits after the pilot work.
