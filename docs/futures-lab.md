# Futures lab (experimental)

`/futures` puts competing futures for one neighborhood, the Financial District
and Battery Park City, on the same table under the same storm. It is a way to ask
better questions about a place. It is not a forecast, a plan or advice, and it
gives no total score.

The [design](superpowers/specs/2027-01-01-urban-futures-lab-design.md) records why
it is built this way.

## What is on the page

| Part | What it does |
|---|---|
| The table | A 3D model from surveyed footprints, heights, streets and trees. Gold is on record today, cyan is water by the model's rule, violet is changed in the chosen future. Hatched water appears only at the high end. Pins are stations. |
| What moved | Beside the model: every measure the chosen future moves from today, in one fixed order, then the ones it leaves. Copy link shares the view. |
| Make your own | Eight sliders beside the model. The plan is kept in the page's address. Undo takes back one move at a time, also when another future replaced the plan. |
| Side by side | Ten measures in five groups, each with its range, the reason for the range and the statement it rests on. |
| Evidence | Thirteen statements with findings for, against and limiting each. The standing (supported, unresolved, contradicted) is computed by a fixed rule in `src/lib/futures/evidence.ts`. |
| Pattern bench | Three daily records folded at any length, with a chance line and made-up controls. It feeds no number in any future. |
| Review room | Three questions with competing answers. A person marks each finding; the page only counts. No AI model is called. Readings stay in the browser or in a file the visitor saves. |
| Decisions | Four decisions, one made and three open, in `src/lib/futures/decisions.json`. A test refuses a closed one that does not name Christopher, a date and a reason. |

Evidence, the pattern bench, the review room and the decisions start folded. A
link into one of them opens it. Below 1200 px the model is pinned to the top of
the screen while the controls pass under it.

The [visitor design](superpowers/specs/2027-01-01-futures-lab-visitor-ux-design.md)
records why the page is arranged this way.

## Data

Only public data, and only totals or shapes. Energy, ramp and sidewalk rows are
added up while fetching and never saved; their count, query and SHA-256 are. No
complaint, address, lot number or owner is stored. Energy is published only for
groups of ten or more properties.

| File | Holds |
|---|---|
| `experiments/data/futures/` | Frozen inputs with provenance and hashes |
| `public/data/futures/baseline.json` | Totals the model reads |
| `public/data/futures/scene.json` | Shapes the table draws |
| `public/data/futures/patterns.json` | Daily records and the bench's results |

Rebuild every published file from the frozen inputs and stop on any difference
(also part of `npm run validate`, so CI runs it):

```bash
npm run futures:check
```

Fetch new inputs from the city, NOAA and ACIS. This changes the frozen data, so
review the diff:

```bash
npm run futures:fetch
```

```bash
npm run futures:compile
```

## Limits

- Coefficients come from a handful of studies, some of them elsewhere. The range
  shown is the spread of those findings, not a confidence interval.
- "Below the water" compares two heights. It knows nothing of waves, flow,
  basements, tunnels or vents.
- Cost, rent, displacement, sewer capacity, upkeep, construction and the electric
  grid are not in it.
- Evidence notes and drafted readings were written with AI assistance from the
  linked sources. They wait for a human reader.
