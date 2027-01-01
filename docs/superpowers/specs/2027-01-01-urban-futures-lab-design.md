# Urban futures lab: design

Status: published 2027-01-01 as an experiment, with a footer link only, by
Christopher's decision. Three decisions are still open (see **Decisions**).

## Intent

Let a visitor set competing futures for one real neighborhood side by side,
see what each one gives and gives up, and find out how much of that is known.
The lab is for asking better questions about a place. It is not a forecast, a
recommendation or a plan.

Place: **Financial District–Battery Park City** (NYC 2020 Neighborhood
Tabulation Area MN0101). It is an official boundary, it sits inside the
substrate Mannahatta already publishes, and NOAA's Battery gauge is at its edge.

## Goals

- Four futures plus the visitor's own, compared on green infrastructure,
  climate resilience, accessibility, energy use and quality of life.
- A playable 3D model made from surveyed geometry.
- Pattern analysis that shows its controls and its failures.
- An evidence panel: sources, assumptions, uncertainty, contradicting findings.
- A review room where competing hypotheses are weighed with no AI model involved.

## Non-goals and anti-goals

- No composite score, ranking or "best" future, anywhere.
- No predictive certainty. Every modeled result is a range with its reason.
- No data about people below a neighborhood or borough total. No names,
  addresses, lot numbers or building identifiers in any published file.
- No AI or network call while the lab runs, beyond loading its own files.
- No change to any existing route, number, dataset or experiment.

## Approaches considered

| Approach | Trade-off | Choice |
|---|---|---|
| Extrude buildings in the existing MapLibre studio | No new dependency; but it needs remote tiles, cannot light a water surface or a model table, and would change the studio | No |
| Embed the OpenCities viewer | Already in the repo; but it is someone else's sandboxed scene and cannot show a hypothetical | No |
| **A separate `/futures` route with Three.js, loaded only there** | One new runtime dependency (MIT), about 130 kB gzipped, on this route only | **Yes** |

## What was borrowed, and what was not

- **Vanta** (`ca898ac`): its published experience contract, not its code. Explore,
  influence, discover; a visual reacts to real parameters, never to decorative
  randomness passed off as evidence; a simulation is labelled; the text
  version is complete without the scene; reduced motion gets a still. The
  repository has no license file, so nothing was copied.
- **DRR** (`6b3e728`, MIT): circular-shift and whitened lead–lag operators ported to TypeScript from its browser engine, and checked against
  that engine on frozen inputs. `docs/product/sibling-technologies.md` decided
  that no DRR result appears in the product until it beats a conventional
  baseline. That still holds for the brief, the studio and the drainage study.
  Here the output is exploratory, sits beside a conventional baseline and
  planted and empty controls, and **feeds no number in any future**.
- **ATLAS** (`e5092a6`, MIT): the claim, challenge, verdict grammar and its rule
  that a verdict is computed from the record, not voted:
  `supported`, `contradicted` or `unresolved`. No code was copied.

## The model

Levers are shares of things that were counted, so futures compete for the same
space. Rain gardens and walking space share one curb (together at most 100%).
Planted and white roofs share one roof (together at most 100%).

| Indicator | Method | Range comes from |
|---|---|---|
| Planted ground and roof | park properties + planted roof + rain gardens, over land area | none: arithmetic on mapped areas |
| Land under trees | the city's canopy figure (13.57%, 2021 lidar) + new curb trees at 8 to 12 m with 20 to 64 m² crowns | assumed spacing and crown size |
| Runoff kept out of sewers | curve-number runoff by surface; planted roofs keep a measured share, rain gardens store street and sidewalk runoff only | DEP monitoring (one of three areas showed no reduction over 1 inch, so the low end is zero), the DEP roof pilot and Carson 2013 |
| Buildings standing below the water | recorded ground elevations under the harbor's still-water peak | sea level rise, NPCC4 |
| Roof turned planted or white | the share set | none |
| Corners near a step-free station | walking distance over the pedestrian graph, 400 m | none: a count |
| Curb ramps passing a two-part screen | surveyed slope and warning surface, 2018–2019 | none: a screen, not ADA compliance |
| Energy used by large buildings | disclosed use, less savings on **offices only** | 18% (median of about 450 ordinary projects) to 37% (18 chosen for success) |
| Street space for walking | sidewalk area + converted curb, over sidewalk and street | none: arithmetic on mapped areas |
| Curb left for loading, pickup and parking | what the other curb uses leave | none; whether less is better is a real question |

Two checks the page reports rather than hides. The city's green-infrastructure
inventory has no asset inside this neighborhood, so today's baseline is zero.
And the building count is compared with FEMA's mapped Sandy zone, which it does
not match exactly (`baseline.json`, `buildings`).

The official outline of MN0101 also holds six slivers of the Brooklyn shore
(5% of its area). They are left out, and the boundary's caveats say so.

Not modeled, and said on the page: cost, rent and displacement, sewer capacity,
waves, basements, tunnels, PATH and ferries, upkeep, construction disruption,
the electric grid.

## Visual identity

From the reference image: a bronze instrument table in a stone hall at dusk, a
model city with a lit river, sand in figures on a black plate. It keeps
Mannahatta's evidence grammar, so the light carries meaning:

- **gold** is on the record today,
- **cyan** is a model estimate, and water,
- **violet** is changed in a future and does not exist. Places are picked by a
  seeded shuffle to match each share, and the page says they are examples.

Dark surfaces hold what the code worked out. The review room is a paper notebook,
because what is written there is a person's own judgment.

Overpass stays the typeface. The two memorable things are the model table and
the **folding plate**, where a record is wound around a circle at a chosen
period and its grains gather into petals only when the rhythm is really there.
The portrait in the reference image is not reproduced.

## Reproducibility

Frozen public aggregates in `experiments/data/futures/` with provenance and
hashes → `npm run futures:compile` → `public/data/futures/`.
`npm run futures:check` rebuilds every published byte and runs in
`npm run validate`, so CI fails if they drift.

Energy, ramp and sidewalk records are aggregated while fetching. The rows are
not committed; their count, query and SHA-256 are. Any published energy group
has at least ten properties.

## Accessibility

WCAG 2.2 AA. The scene is a picture of numbers that are all on the page as
text. Every control is a native input. Motion stops with one button and never
starts under reduced motion. Without WebGL the lab is complete.

## Decisions

Held in `src/lib/futures/decisions.json` and shown on the page. The first is
decided; the others are open.
A test refuses a closed decision that does not name Christopher, a date and a
reason. The test cannot prove who edited the file; review of the commit does.

1. Should the lab be published? **Yes, 2027-01-01**: as an experiment, with a
   footer link only, so not in the main navigation.
2. Are this neighborhood and these four futures the right ones to show?
3. Do the curated evidence readings stand? They were drafted with AI
   assistance from the cited sources and need a human reader.
4. May a DRR-style reading ever inform a future?

## Interpretation to confirm

The request says to "clearly label/ imply predictive certainty". Taken with
"grounding every technical capability in evidence", this is read as: label
uncertainty clearly and **do not** imply predictive certainty.
