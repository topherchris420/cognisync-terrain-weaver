# Mannahatta

## See what a parking lot could become.

Start with a real place. Trace its outline, then imagine what changes when asphalt makes room for a rain garden or permeable paving.

**Two retrofits. One storm. One page.** Compare estimated runoff, cost ranges and parking tradeoffs under the same rain. Take a one-page field brief, with its sources and uncertainties, into your first site visit.

**[Open Mannahatta](https://phaseroot.vercel.app/)** · [Explore Washington, DC](https://phaseroot.vercel.app/city) · [View a sample field brief](docs/product/flushing-field-brief.pdf)

[![The Mannahatta home page: a Queens parking lot from above, outlined in yellow, with a rain garden taking 6% of the lot along its low side. After one inch of rain the model keeps 1,240 of 1,880 cubic feet of runoff on the lot, for about $31,000.](docs/images/home.jpg)](https://phaseroot.vercel.app/)

*Model estimates on a mapped outline. Not surveyed geometry, a flood simulation or a construction drawing.*

## With thanks to OpenCities

A special thank you to [William Zhu](https://github.com/william-wei-zhu) and the contributors to [OpenCities](https://github.com/william-wei-zhu/opencities) for building and sharing an open-source 3D world of real places. OpenCities makes it possible for Mannahatta to put proposed changes to a parking lot in the context of a living neighborhood. The city viewer is their work; the screening calculations and field briefs are Mannahatta’s.

Thank you, William. This is what open-source collaboration makes possible.

[Explore OpenCities](https://opencities.dev/) · [Source repository](https://github.com/william-wei-zhu/opencities) · [Data licenses and attribution](https://github.com/william-wei-zhu/opencities/blob/main/DATA-LICENSE.md)

OpenCities code is MIT-licensed, its city database is generally ODbL-licensed, and individual sources retain their own terms. Mannahatta retains the [OpenStreetMap contributor credits and place-specific source notices](src/lib/city/README.md).

## Walk a block in Washington, DC

[Half Street SW field study](https://phaseroot.vercel.app/city/half-street) · Switch between the FEMA overlay and a proposed layout. Test a storm with partially full storage, then print a worksheet for the survey team. Download visit notes before leaving the page. [Methods and field checks](src/lib/city/README.md#half-street-sw-field-study).

[Try Mannahatta × OpenCities](https://phaseroot.vercel.app/city). Pick one of three surface lots near South Capitol Street. Walk the block in [William’s OpenCities](https://github.com/william-wei-zhu/opencities), then compare two retrofits on the mapped outline. Sketch trees, print the field brief or export the estimates as a local study for the experimental R.A.I.N. Urban Studio. The tree row is a visual idea only. [Sources, data licenses and limits](src/lib/city/README.md).

## Explore a New York neighborhood

[City to Site](https://phaseroot.vercel.app/open-cities/index.html) opens at 88 Madison Street in Manhattan when you start the optional viewer. **Return to Madison Street** moves closer to the lot. **Draw a Manhattan brief** centers the aerial there with zero corners. Check the current pavement and mark it yourself before comparing options. The Queens study uses its own aerial and field brief outside the 3D model’s reach. [New York sources and viewer checks](src/lib/city/README.md#new-york).

## From address to site visit

1. **Find the lot** and mark its corners on satellite imagery.
2. **Compare** it today with two options: runoff, cost range, parking given up. Rain days come from the nearest complete NOAA gauge, or type your own design storm and unit costs.
3. **Take it to the site.** One page with the mapped soil and slope, what is unknown and what to check on foot. Beside it, an aerial at an engineer's scale to mark up, and the whole calculation as a spreadsheet.
4. **Keep the record.** Save the lot to Sites, note what you found, and have a second person sign any change.

Free, with no account. Saved lots stay in your browser. Samples: a [Queens brief](docs/product/flushing-field-brief.pdf), where two published parking counts disagree, and [its calculation](docs/product/flushing-calculation.xlsx); a [Kingston, NY brief](docs/product/kingston-field-brief.pdf), outlined by hand, and [its mark-up sheet](docs/product/kingston-mark-up-sheet.pdf).

## What it can't tell you

This is pre-feasibility screening. It is not a drainage design, a flood prediction, a code-compliance determination or an infiltration guarantee. An outline drawn on imagery is not a survey, mapped soil and slope change no number, costs are published U.S. ranges unless you enter yours, and no built retrofit has been monitored to check the numbers.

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
