# Two retrofits. One storm. One page.

Outline any parking lot in the United States. Mannahatta compares a rain garden with permeable paving under the same rain, then prints a one-page brief for the first site visit.

### [Screen a parking lot](https://phaseroot.vercel.app/)

[![The Mannahatta home page: an address box beside a Queens parking lot shown today, with a rain garden and with permeable paving. After one inch of rain the model sends 1,880 cubic feet of runoff off the lot today, 640 with the rain garden and 470 with permeable paving.](docs/images/home.png)](https://phaseroot.vercel.app/)

*Model estimates on a mapped outline. Not surveyed geometry, a flood simulation or a construction drawing.*

## From address to site visit

1. **Find the lot** and mark its corners on satellite imagery.
2. **Compare** it today with two options: runoff, cost range, parking given up. Change one and the storm stays fixed. Rain days come from the nearest complete NOAA gauge.
3. **Print** the page. It says what was assumed, what is unknown and what to check on foot, and its link reopens the same scenario.

Free, with no account. Sample briefs: [Queens, where two published parking counts disagree](docs/product/flushing-field-brief.pdf), and [Kingston, NY, outlined by hand](docs/product/kingston-field-brief.pdf).

## What it can't tell you

This is pre-feasibility screening. It is not a drainage design, a flood prediction, a code-compliance determination or an infiltration guarantee. An outline drawn on imagery is not a survey, costs are published U.S. ranges, and no built retrofit has been monitored to check the numbers.

The wider project also routes water over terrain. Tested on a held-out storm, that model **did not beat simple low elevation** at locating reported street flooding ([R5 report](experiments/routing/R5-311-association-holdout/REPORT.md)). The brief does not use it.

## Methods and evidence

| | |
|---|---|
| [How the brief is calculated](docs/product/demonstrations.md#field-brief) | Inputs, methods, sources and limits |
| [Technical overview](docs/technical-overview.md) | The map studio, water models, evidence files and architecture |
| [Experiments](experiments/INDEX.md) | Every registered test, including the ones that failed |
| [Validation protocol](docs/validation-protocol.md) | What was declared in advance |
| [Pilot notes](docs/product/field-brief-pilot.md) | How to test the brief with practitioners, and what comes next |

## Run it locally

Requires Node.js 22.

```bash
npm ci
```

```bash
npm run dev
```

Checks: `npm test`, `npm run typecheck`, `npm run lint` and `npm run validate`. Backend setup for live map analysis is in the [technical overview](docs/technical-overview.md#run-locally).

[![CI](https://github.com/topherchris420/cognisync-terrain-weaver/actions/workflows/ci.yml/badge.svg)](https://github.com/topherchris420/cognisync-terrain-weaver/actions/workflows/ci.yml) · Built by [Vers3Dynamics](https://vers3dynamics.com) · [MIT license](LICENSE)
