# Urban futures lab: design

Status: built on a branch for review. Not merged, not published. Christopher
decides whether it ships (see **Decisions**).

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
- **DRR** (`6b3e728`, MIT): depth, circular-shift and whitened lead–lag
  operators ported to TypeScript from its browser engine, and checked against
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
| Planted ground and roof | park properties + planted roof + rain gardens, over land area | geometry only |
| Street trees | 2015 census count + trees added per length of converted curb | spacing assumption |
| Rain kept out of the sewers | curve-number runoff by surface, less measured roof retention and rain-garden storage | Carson 2013 and DEP monitoring; DEP found no reduction in larger storms in one area, so the low end there is zero |
| Buildings below the water | count of recorded ground elevations under a Sandy-height tide plus sea level rise | NPCC4 10th–90th percentile |
| Dark roof left | share of roof neither planted nor white | geometry only |
| Corners near a step-free subway | walking distance over the pedestrian graph, 400 m | none: a count |
| Curb ramps passing the screen | surveyed slope and warning surface | none: a screen, not ADA compliance |
| Energy used by large buildings | disclosed use, less metered retrofit savings | 18% (447 projects) to 37% (18 chosen for success) |
| Shade over the street | trees × crown area, over street area | crown-size assumption |
| Walking room | sidewalk area + converted curb | geometry only |

Not modeled, and said on the page: cost, rent and displacement, sewer capacity,
waves, basements, tunnels, PATH and ferries, upkeep, construction disruption,
the electric grid.

## Visual identity

From the reference image: a bronze instrument table in a stone hall at dusk, a
model city with a lit river, sand in figures on a black plate. It keeps
Mannahatta's evidence grammar, so the light carries meaning:

- **gold** is on the record today,
- **cyan** is a model estimate, and water,
- **violet** is proposed and does not exist.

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

Held in `src/lib/futures/decisions.json`, all open, and shown on the page.
A test refuses a closed decision that does not name Christopher, a date and a
reason. The test cannot prove who edited the file; review of the commit does.

1. Does the lab ship, and is it linked from the main navigation?
2. Are this neighborhood and these four futures the right ones to show?
3. Do the curated evidence readings stand? They were drafted with AI
   assistance from the cited sources and need a human reader.
4. May a DRR-style reading ever inform a future?

## Interpretation to confirm

The request says to "clearly label/ imply predictive certainty". Taken with
"grounding every technical capability in evidence", this is read as: label
uncertainty clearly and **do not** imply predictive certainty.
