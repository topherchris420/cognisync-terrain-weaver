# Guided demonstrations

Route: `/demos`. No account, no AI call, no live network request beyond the
page and its frozen data file, so a first result appears in seconds.

Each demonstration follows the same three steps (Understand → Transform →
Compare) and answers the same five questions in order:

1. What's the problem?
2. What can you change?
3. What does the model estimate?
4. How reliable is this?
5. What decision does this support?

Every number carries a shape-coded stamp: gauge or satellite (measured),
reference dataset, model estimate, assumption, hypothetical change, or
illustrative. None of these stamps means "validated": no output of the
demonstrations has been checked against field outcomes. A "Demonstration"
flag under every title says so: use it to decide what to look at next, not
as a finding.


## Data: frozen, real and dated

`npm run demos:fetch` downloads each fixture once, records its sources, method,
caveats and a content hash, and writes it to `public/data/demos/`. The pages
read only those files. `npm run demos:derive` rebuilds the validation
fixture from them, and a test fails if the committed copy drifts.

| Fixture | Sources (licence) | Retrieved |
|---|---|---|
| `flushing-parking-field.json` | OpenStreetMap way 546943598 (ODbL); NOAA GHCN-daily Central Park USW00094728, 2015–2024 (U.S. Government work) | 2026-12-11 |
| `kakheti-tsinandali.json` | OpenStreetMap way 1053288841 (ODbL); Sentinel-2 L2A via Element 84 Earth Search, 2019–2026 (Copernicus terms); AWS Terrain Tiles, SRTM (public domain); SoilGrids 2.0 (CC BY 4.0); NASA POWER daily reanalysis (open) | 2026-12-11 |

## 1. Parking lot → green infrastructure

**Place.** Flushing #2 Municipal Parking Field, Queens: 2,652 m² of asphalt,
87 mapped spaces (OpenStreetMap; not checked on site).


| Question | Answer in the page |
|---|---|
| Problem | Asphalt sheds almost all rain. In much of New York that runoff goes to combined sewers. Whether this lot does is stated as **not checked**. |
| What you can change | Four presets plus sliders: bioretention share and the asphalt draining to it, permeable paving share, tree-trench share. Four design storms: a typical rain day (median wet day, 7.1 mm), the first inch (25.4 mm, the depth in NYC's 2010 Green Infrastructure Plan), a heavy day (95th percentile, 38.7 mm) and the wettest day of 2015–2024 (181 mm). |
| Model estimate | Runoff today and with the retrofit for the chosen storm; share kept out over ten real years replayed day by day; construction cost; cost per m³ a year; parking spaces given up. |
| Reliability | Asphalt runoff (CN 98) is solid. Storage per practice is a published-design range. Soil infiltration under the lot is unknown. Rain is 11 km away and daily. Costs come from other U.S. cities. No built retrofit has been monitored. |
| Decision | Whether the lot deserves a feasibility study and which mix to study first. |

**Default result** ("Planted edges": 6 % bioretention, 10:1 loading, first inch):

- 53 m³ of runoff today. About two-thirds (66 %) of that is kept out under every
  storage assumption, because only the asphalt draining to the basins can be
  captured. The page says this in words rather than showing "66 % to 66 %".
- Over a typical year, 51–61 % of runoff is kept out (about 1,200–1,450 m³ a year).
- Construction about $31,000 (range $17,000 to $69,000), "not a quote".

### Field brief

`/demos/parking-lot/brief` compares two of the options above, a rain garden and
permeable paving, against the lot today under one storm. The sheet on screen is
the sheet that prints, so there is one set of numbers. U.S. units come first.
[Your own lot](#your-own-lot) runs the same calculation.

| Part | Where it comes from |
|---|---|
| Lot area and outline | OpenStreetMap way 546943598. All of it is treated as asphalt, TR-55 CN 98 |
| Storm | The same four as above, or a depth the preparer types (0.1–20 in) with its source, printed as entered and not checked. Changing an option never changes the storm or the untreated lot |
| Runoff kept out | Runoff leaving today minus runoff leaving with the option, from `stormCapture` in `src/lib/agri/gi.ts` |
| Storage range | The published low and high storage depths. At the first inch it does not move the result, because storage has room for everything sent to it. The page says that this is not certainty |
| Cost | Footprint times the published unit-cost range, from `retrofitCost`, or times a unit cost the preparer types ($1–500/ft²). Construction only |
| Storage depth | The published range for each practice, printed in inches of water held |
| Soil and slope | [Public records](#soil-and-slope), printed as untested. They change no runoff or cost figure |
| Lot area treated | Footprint plus the asphalt assumed to drain to it, at 10:1 for the rain garden and 1.5:1 for paving. When this reaches the whole lot, the page warns that real runoff would bypass |
| Spaces by area | The rain garden's share times each published count (NYC DOT 82, OpenStreetMap 87). Neither is treated as correct |
| Drawings | The mapped outline in local metres, each practice at its true share. Placement is illustrative. Where lidar shows a clear fall, an arrow marks it and the garden is drawn on the low side |

A visitor can give the rain garden 1–15 % of the lot and paving 5–50 %. The
link in the footer reopens the scenario. If the storm, area, outline, source
date or a share is missing or out of range, the page lists what is wrong, shows
no numbers and disables printing.

Two more pages sit beside the brief, from the same inputs:

- **Aerial to mark up.** The outline on Esri World Imagery at a standard
  engineer's scale (10 to 1,000 ft to the inch), with a 3-inch scale bar, a
  north arrow, the high and low corners in lidar and a key of symbols
  ([sample](kingston-mark-up-sheet.pdf)). It is not a survey or a construction
  drawing. Check the bar with a ruler, since printers rescale.
- **The math.** Every step from rain to cost, with its method
  (`src/lib/agri/briefMath.ts`). The spreadsheet has working formulas
  ([sample](flushing-calculation.xlsx)), and a test recalculates them against
  the model.

### Soil and slope

`src/lib/agri/groundRecords.ts` reads both when a lot is outlined. The Queens
values are stored, so that page needs no network.

| Record | Method |
|---|---|
| Soil | USDA Soil Data Access: the map unit covering most of the outline, its share, and its hydrologic group, drainage class, water table and bedrock depth where USDA gives them. Paved lots are often mapped as "Urban land" with no group, and the brief says so |
| Slope | USGS 3DEP elevation on a 48 × 48 grid. A plane is fitted to the cells inside the outline. A direction is given only when the fall is at least 0.5 % and the plane explains at least half of the variation. Cells coarser than 3 m are not used |

Neither is a soil test or a survey. When a service does not answer, the brief
says so, leaves the record out and still prints.

### Your own lot

`/brief` takes any U.S. lot. The visitor searches for an address, marks the
corners on Esri World Imagery, and gets the same comparison and the same sheet
from the same functions (`buildBrief` in `src/lib/agri/parkingFieldBrief.ts`).
Three inputs differ, and the sheet says so:

![The outline step: a municipal parking lot in Kingston, New York, marked with five corners on satellite imagery, with its area, name and an optional parking count beside the map.](../images/outline-lot.jpg)

*Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community.*

A tap on a side adds a corner there; any other tap adds the next one. Tapping a
corner selects it for removal. Undo takes back the last change, and one drag is
one change (`src/lib/agri/outlineEdits.ts`). Undo starts empty after a reload.

| Input | For your own lot |
|---|---|
| Area | The drawn outline, measured on the WGS84 ellipsoid (`src/lib/agri/siteBrief.ts`). The Queens outline comes out within 0.1 % of the area in its fixture. Under 1,000 ft², over 10 acres, crossed sides and slivers are refused |
| Rain days | Daily totals for 2015–2024 from the nearest NOAA gauge within 50 km that is missing no more than 5 % of days, read from the Applied Climate Information System (`src/lib/agri/gaugeRain.ts`). A missing day or a multi-day total is left out, never counted as dry. The sheet names the gauge, its distance and how many days are missing |
| Parking count | Whatever the visitor enters, printed as unchecked. With none, the sheet says none was supplied and gives the pavement area instead |

The first inch is New York's planning depth. Elsewhere the sheet adds that the
local rule may differ. If no gauge qualifies, or the service does not answer,
that is the only storm offered. A link names its gauge, and a reopened brief
uses that gauge or none.

There is no account and nothing is uploaded. The outline, name, typed storm
and costs are in the link, so anyone with the link can read them, and like any link it
reaches the web host when it is opened. A lot is kept in the browser only if the
visitor saves it to [Sites](#sites). The address
goes to OpenStreetMap's Nominatim, map tiles come from Esri, and the gauge
search sends a box rounded to 0.01 degree, about 1 km. The outline goes to USDA
for the soil map, and the box around it to USGS for elevation.

### Sites

`/sites` holds the lots a visitor has saved from a brief: all of them under one
storm, what the visit found, and which version of the scheme stands
(`src/lib/agri/siteRecord.ts`). It adds no estimate of its own. Every volume and
cost is worked out again by `buildBrief` from the saved lot and scenario.

![A site record for the Queens lot: six checks to make on the visit beside the agreed scenario, where the rain garden keeps 1,240 of 1,880 cubic feet and permeable paving 1,410.](../images/site-record.jpg)

- **Checks.** The six on the brief: stalls, drains, accessible routes, slope,
  chargers, soil. Soil waits for drains and slope, because a test spot has to be
  somewhere water can reach. Pick today's weather and the list reorders: snow rules out
  five of the six, and rain puts drains and slope first. That is a rule of thumb
  written down, not a forecast.
- **Evidence.** Each input is listed as checked on site, published but unchecked,
  entered but unchecked, in conflict or missing. A check does not change a
  number. A conflict stays on show until the count is settled.
- **Changes.** A proposed change shows what it does to runoff, cost and parking
  before anyone signs. It takes effect only when a preparer and a reviewer have
  both signed. They have to be two names, unless the signer says they
  work alone, and then the record says so.
- **Record.** Every step is an entry that carries the hash of the one before it, so
  a record edited outside the app is refused. It does not prove who
  wrote an entry: names are typed, not verified, and someone who rewrites the
  whole file can rehash it. A sign-off here is not a professional seal.

Records stay in that browser (`localStorage`) and are lost if its data is cleared.
Downloading a copy is the only backup, and opening it elsewhere is how to share it.

**Sources.** USDA TR-55 (CN 98, Ia = 0.2S). Unit costs: Headwaters Economics
(2022), $18/ft² for bioretention and $18.25/ft² for permeable pavement; City of
Wentzville, MO, $10–40/ft²; Wisconsin Sea Grant, porous asphalt $5.32/ft² and pavers
$9.05/ft²; Georgia coastal factsheet, $11.28–57.35/ft² for permeable; UNM GARDB tree trench
$10–15/ft² plus $850 per tree. All sources are listed in the page footer.

## 2. Vineyard vegetation and water

**Place.** A 41-hectare block mapped as vineyard in OpenStreetMap near
Tsinandali village, Kakheti, Georgia (way 1053288841), at 651–719 m on the right
bank of the Alazani. Tsinandali gives its name to a protected appellation
(registered 2005), but whether this block lies inside the registered area
was not checked. The operator was **not identified or contacted**. It is a
publicly mapped location, not a customer.


| Question | Answer in the page |
|---|---|
| Problem | Nobody can walk 41 ha every week. When is a change unusual enough to justify a walk, and how do slope and soil shape water and erosion risk? |
| What you can change | Season (2019–2026); map layer (true colour, NDVI, NDMI); inter-row management (five covers × rows downhill, across the slope or terraced); irrigation (rainfed, regulated deficit at 50 % of demand, full replacement). |
| Model estimate | The season against the field's own range from the other years; alerts with what they could and could not know; soil loss relative to bare, tilled, downhill rows; vine water demand, the rain range, runoff and drainage losses, the first date rainfed vines run short, and irrigation in mm and m³ under three bracketing scenarios. |
| Reliability | Canopy signals are measured but mix vines, soil and grass in 10 m pixels. Alerts are unscored. Reanalysis rainfall is not calibrated to a local gauge; the ±25 % perturbation is illustrative. Root depth and soil water holding are assumptions. Soil loss is a ratio only. |
| Decision | Which assumptions matter in the illustration and what observations would help check them. Not for scheduling irrigation, diagnosing crop stress, or choosing a treatment. |

**What the page refuses to say.** A low canopy signal is described as
lower than this field's usual range, never as a diagnosis. The alert card
lists six possible causes on an equal footing (water stress; hedging, topping
or leaf removal; mowing or drying of the inter-row cover; hail or storm damage;
earlier harvest or vine removal; pests or disease). It also says what the
satellite cannot tell, and that the next step is to walk the lowest-reading part and record
what is seen before any treatment. Confidence is never higher than
"moderate" (enforced in the type). The modelled water condition at the
time is shown as context, not as a cause.

**How often it alerts.** In 4 of 8 seasons, with 9 alerts in total
([A1](../../experiments/agriculture/A1-kakheti-alert-rate/REPORT.md)). The
page shows this and says it is too often to send to a grower without
calibration against their records.

**Irrigation estimate** (full replacement, central scenario, median over 8
seasons: 213 mm under uncorrected NASA POWER rainfall). The deliberately
hypothetical ±25 % rainfall change moves it by a median 72 mm, versus 41 mm
for root-zone water ([A3](../../experiments/agriculture/A3-irrigation-sensitivity/REPORT.md)).
The three scenarios illustrate sensitivity; they are not a probability range
or irrigation advice.

## 3. Restoration strategies

**Place.** An **illustrative** overgrazed hillslope, labelled as such
everywhere. It is invented so the method can be explained without implying a
real site's outcome.


| Question | Answer in the page |
|---|---|
| Problem | Bare, compacted ground loses soil and sheds rain; funders ask which approach to take and why. |
| What you can change | Five strategies (continue grazing; rest; rest and seed natives; rest, seed and contour structures; rest and plant shrubs and trees), hydrologic soil group A–D, and storm size. |
| Model estimate | Soil loss relative to continued grazing (USDA Handbook 537 cover factors); storm runoff by TR-55 curve numbers under two initial-abstraction conventions; years to establish; cost class; risks. |
| Reliability | The slope is invented. Cover after recovery, years and cost classes are broad assumptions. Gullies, landslides and wind erosion are not modelled. Shrubs are credited only for ground cover, and curve numbers do not credit bunds. Both limits are stated next to the charts. |
| Decision | Which two or three strategies deserve a field trial or a costed plan, and what to measure to tell them apart: ground cover each spring and sediment caught behind a silt fence. |

## Accessibility and performance

- Every chart has a table view and a text summary. Direct labels sit at least
  14 px apart. The hypothetical line is dashed and purple, so it never relies on
  colour alone. Stamps differ by shape as well as colour.
- Controls are native radios and range inputs with visible labels and focus
  rings. Pages work at 390 px width.
- Demonstration routes are lazy-loaded and do not pull in MapLibre. Bundle
  sizes are in the PR.

## What would make these demonstrations evidence rather than illustration

| Demo | Next step that would change its evidence level |
|---|---|
| Parking lot | Infiltration test and drainage survey at one real lot, then monitor a built retrofit through a season |
| Vineyard | A grower's scouting log and irrigation records for one or more blocks, to score alerts (precision and recall) and the water-balance timing against soil-moisture probes |
| Restoration | Replace the invented slope with a real site that has before-and-after cover measurements |
