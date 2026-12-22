# Two retrofits. One storm. One page.

Mannahatta compares two ways to rebuild a parking lot under the same rain, then prints a one-page brief for the first site visit.

### [Create a field brief](https://phaseroot.vercel.app/demos/parking-lot/brief)

[![A field brief comparing a Queens parking lot today with a rain garden and with permeable paving under the same first inch of rain. Modeled runoff leaving the lot is 53 cubic meters today, 18 with the rain garden and 13 with permeable paving.](docs/images/field-brief.png)](docs/product/flushing-field-brief.pdf)

*From the app: Flushing #2 Municipal Parking Field, Queens. Model estimates on a mapped outline. Not surveyed geometry, a flood simulation or a construction drawing.*

## On the page

- **The comparison.** The lot today beside two options, with runoff, cost range and drained area. Change one and the storm stays fixed.
- **What isn’t settled.** Published parking counts that disagree, untested soil, unverified drains.
- **What to check on foot.** Six items and room for notes, plus a link that reopens the same scenario.

No account needed. [See a sample brief (PDF)](docs/product/flushing-field-brief.pdf).

## What it can't tell you

This is pre-feasibility screening. It is not a drainage design, a flood prediction, a code-compliance determination or an infiltration guarantee. It covers one Queens lot today, and no built retrofit has been monitored to check its numbers.

The wider project also routes water over terrain. Tested on a held-out storm, that model **did not beat simple low elevation** at locating reported street flooding ([R5 report](experiments/routing/R5-311-association-holdout/REPORT.md)). The brief does not use it.

## Methods and evidence

| | |
|---|---|
| [How the brief is calculated](docs/product/demonstrations.md#field-brief) | Inputs, methods, sources and limits |
| [Technical overview](docs/technical-overview.md) | The map workstation, water models, evidence files and architecture |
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
