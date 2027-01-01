<div align="center">

# Mannahatta

## Every place has another possibility.

A parking lot today. A rain garden tomorrow.

Mannahatta is a map-based design instrument for exploring how the ground beneath our cities could change. Begin with a real place. Draw its outline, keep the rainfall the same, and compare two ways to make room for water.

**[Explore Mannahatta](https://phaseroot.vercel.app/)** · [See a sample field brief](docs/product/flushing-field-brief.pdf)

**[Study drainage](https://phaseroot.vercel.app/drainage)** · [Try a worked example](docs/product/half-street-drainage.pdf) · [Read the field guide](docs/product/drainage.md)

[![The Mannahatta home page showing an outlined Queens parking lot with a proposed rain garden along its low side.](docs/images/home.jpg)](https://phaseroot.vercel.app/)

</div>

*Flushing, Queens. A mapped parking lot and an illustrative rain garden covering 6% of its area. For one inch of rain, the model estimates 1,240 of 1,880 cubic feet of runoff kept out, at an estimated construction cost of about $31,000. Not a survey, flood simulation, or construction drawing.*

## Where does the rain go?

[![A drop of water falls into a ripple, from the 42-second Mannahatta film.](public/film/poster.webp)](https://phaseroot.vercel.app/film/index.html)

**[Watch the film](https://phaseroot.vercel.app/film/index.html)** · 42 seconds · [Visual description and source credits](public/film/credits.md)

An artistic introduction, not a measured demonstration of rainfall or flooding. With thanks to William Zhu and the OpenCities contributors.

## From a city to a single corner.

Explore neighborhoods in New York City and Washington, DC with the optional OpenCities 3D viewer. Then return to the mapped ground to examine a specific parking lot.

### New York City

[Explore Manhattan](https://phaseroot.vercel.app/open-cities/index.html) at 88 Madison Street. Return to the lot, then choose **Draw a Manhattan brief** to trace its outline from imagery. No corners are supplied. Confirm the current pavement yourself. The Queens field study uses its own aerial and evidence outside the 3D model’s coverage. [New York sources and viewer checks](src/lib/city/README.md#new-york).

### Washington, DC

[Walk South Capitol Street](https://phaseroot.vercel.app/city). Choose one of three mapped lots, compare two retrofits, sketch illustrative trees, print the result, or download a local study for the experimental [R.A.I.N. Urban Studio](https://github.com/topherchris420/lop-nur-twin). Trees are visual only and do not change the estimates. [Sources, licenses and limits](src/lib/city/README.md).

[Study Half Street SW](https://phaseroot.vercel.app/city/half-street). Compare a proposed layout with the FEMA overlay, test partially full storage, and print a worksheet for the survey team. Download visit notes before leaving. [Methods and field checks](src/lib/city/README.md#half-street-sw-field-study).

### With thanks to OpenCities

A special thank you to [William Zhu](https://github.com/william-wei-zhu) and the contributors to [OpenCities](https://github.com/william-wei-zhu/opencities) for making an open-source 3D world of real places. The city viewer is their work. The screening calculations and field briefs are Mannahatta’s.

[Explore OpenCities](https://opencities.dev/) · [Source repository](https://github.com/william-wei-zhu/opencities) · [Data licenses and attribution](https://github.com/william-wei-zhu/opencities/blob/main/DATA-LICENSE.md)

OpenCities code is MIT-licensed; its city database is generally ODbL-licensed, and individual sources retain their own terms. Mannahatta retains the [OpenStreetMap contributor credits and place-specific source notices](src/lib/city/README.md).

## Futures Lab

What if you could hold the storm still and change the city?

Mannahatta’s experimental Futures Lab lets you compare four versions of Lower Manhattan under the same rain and tide.

[![Watch Resonance. A researcher studies a glowing model of a city.](public/film/resonance.webp)](https://phaseroot.vercel.app/film/resonance.mp4)

**[Watch Resonance](https://phaseroot.vercel.app/film/resonance.mp4)** · A 32-second film by Vers3Dynamics · **[Open Futures Lab](https://phaseroot.vercel.app/futures)**

Start at the curb. **Sponge** gives most of the space to rain gardens. **Open door** makes more room for walking and seating and adds step-free access at stations. **Sea gate** tests a coastal barrier, while **Quiet machines** explores energy upgrades in office buildings.

Adjust the sliders to try your own mix. Compare the estimates side by side and [check the evidence and limits](docs/futures-lab.md) behind them.

## Draw. Compare. Take it outside.

### Make it your place.

Find a U.S. address and mark its corners on satellite imagery. Add a corner along a side, adjust a point or undo your latest change without redrawing the lot.

![Kingston, New York: an outline of a parking lot with its mapped area and optional parking count.](docs/images/outline-lot.jpg)

*Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community. Outline drawn on imagery, not surveyed geometry.*

### Two possibilities. One storm.

Compare a rain garden and permeable paving against the lot today. The rainfall stays fixed as you change the treatment shares. See the estimated runoff, construction cost ranges and parking tradeoffs side by side. Use rain days from the nearest qualifying NOAA gauge when available, or enter your own design storm and unit costs.

### One page for the first visit.

Print a field brief with mapped soil and slope, the assumptions behind your results, gaps in the evidence, and what to check on foot. Take a scaled aerial to mark up and a spreadsheet with the calculation. Save the lot to Sites, record what you find, and have a second person sign any change.

![A saved Queens site record showing field checks and the agreed scenario with separate estimates for rain garden and permeable paving.](docs/images/site-record.jpg)

Free, with no account required for the field brief. Saved lots stay in your browser. Map and source lookups contact external providers; sharing a scenario link reveals its included inputs. [Privacy and methods](docs/product/demonstrations.md#your-own-lot).

**Explore the evidence:** [Queens field brief](docs/product/flushing-field-brief.pdf) (two published parking counts disagree) · [Queens calculation](docs/product/flushing-calculation.xlsx) · [Kingston field brief](docs/product/kingston-field-brief.pdf) · [Kingston mark-up sheet](docs/product/kingston-mark-up-sheet.pdf).

## After the brief

Follow either layout from the brief into a **[drainage study](docs/product/drainage.md)**, or enter a measured catchment area without a map. Open `/drainage` for Half Street SW. Try the same storm with half the storage occupied and see how quickly the outlet becomes a constraint.

| Question | What the study provides |
|---|---|
| Could water reach a doorway? | A conditional flood prediction at one low point, with depth, timing, spill and an asphalt comparison. Enter a storm or request 24 hours of NWS precipitation. |
| What could reduce ponding? | Preliminary drainage design for separate treatment areas, effective storage depth, inlet, shared pipe, downstream capacity and extra detention. |
| Which requirements are met? | A determination against selected DC or NYC stormwater criteria, or a documented local minimum. Compare project credits and record an agency decision separately. |
| What would an infiltration guarantee cover? | A measurable acceptance target, a check of current as-built tests against signed provider terms and a record of conditions and remedies. |

Save a local study file, download one-minute data or print the report. The original one-page brief remains a pre-feasibility screen. Mapped soil and slope change no number. Costs are published U.S. ranges unless you enter yours.

## Limits

The drainage study starts with assumed site conditions. No built retrofit here has been monitored to establish prediction accuracy. Use official warnings for flood safety. Obtain a survey and engineering review before construction, a determination from the permitting authority for regulatory approval and an executed agreement from the provider for any guarantee.

The wider project also routes water over terrain. Tested on a held-out storm, that model **did not beat simple low elevation** at locating reported street flooding ([R5 report](experiments/routing/R5-311-association-holdout/REPORT.md)). The brief does not use it.

## Methods and evidence

| | |
|---|---|
| [How the brief is calculated](docs/product/demonstrations.md#field-brief) | Inputs, methods, sources and limits |
| [Drainage field guide](docs/product/drainage.md) | Equations, regulatory editions, field evidence, privacy and examples |
| [Technical overview](docs/technical-overview.md) | The map studio, water models, evidence files and architecture |
| [Futures lab](docs/futures-lab.md) | Experimental: four futures for Lower Manhattan, their evidence, and how to rebuild them |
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
