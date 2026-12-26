# South Capitol Street study

[Open the study](https://phaseroot.vercel.app/city). Choose a numbered lot on the local plan or in the list. **Explore in 3D** opens William’s [OpenCities](https://github.com/william-wei-zhu/opencities) neighborhood. Switch to **Walk here** to start on a nearby street, drag to turn, and hold the arrows to move. **Recenter** returns to the selected lot. Select a different pin to move the same storm to another outline.

## What the map supplies

The three surface parking outlines are [way 48110941](https://www.openstreetmap.org/way/48110941) v8, [way 48102054](https://www.openstreetmap.org/way/48102054) v6 and [way 52299330](https://www.openstreetmap.org/way/52299330) v4. The names in the selector describe nearby streets. The shapes were cross-checked against the [OSM map extract](https://api.openstreetmap.org/api/0.6/map.json?bbox=-77.011,38.870,-77.001,38.881) on December 26, 2026. Current use, pavement, property boundaries, access and drainage need a site visit.

- [dc-lots.json](dc-lots.json) stores closed longitude, latitude rings. The shared WGS84 lot calculation measures each outline. Only the midpoint of its bounding box changes to latitude, longitude for the OpenCities camera and tour pin.
- [dc-blocks.json](dc-blocks.json) stores selected building footprints and street centerlines from the same extract, clipped to a 420 × 260 m neighborhood, rounded to 0.1 m. X points east and Y south, using 111,320 m per degree and a cosine correction for longitude at the file’s origin. The north-up plan omits detail.
- Both data files and their mapped outlines are [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep the credits and share published database improvements under ODbL. The repository code license does not replace these terms.
- Preserve the built-in credit line and [OpenCities data terms](https://github.com/william-wei-zhu/opencities/blob/main/DATA-LICENSE.md). The [Washington source register](https://opencities.dev/places/us/washington/place.json) includes [© DC GIS](https://opendata.dc.gov/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and public-domain USDA NAIP. OpenCities supplies the MIT-licensed viewer remotely. No city bundle, avatars or audio are redistributed here.

## What changes the numbers

Only the lot, storm and treatment shares enter the two comparisons. Both use the existing field brief and its separate storage and construction cost ranges. The first inch is a common reference, with other depths offered as illustrative scenarios. These are not local design storms. The sketch uses the same outline and approximate footprint shares. Planting, striping and placement are illustrative. Trees, building picks, streets and time of day do not enter the model. Never add the two runoff reductions. The printout uses the same calculation and preserves the lot, storm and shares in its link.

## Privacy and failure behavior

The local plan and estimates need no map request. On demand, an opaque sandbox loads the live viewer, assets and map files from opencities.dev and maps.opencities.dev. Those hosts see ordinary network requests. The SDK can change independently. No key, microphone, geolocation or multiplayer session is requested. The parent sends only fixed public stops and the current stop ID. A building pick can change a text label only. A failed load leaves the local plan, comparison and printout available.

**Download study** writes a local mannahatta-urban-v1 JSON file for [R.A.I.N. Urban Studio](https://github.com/topherchris420/lop-nur-twin/blob/main/docs/RAIN_OPEN_STUDIO.md). It includes the open ring in longitude, latitude order, the source, area in m², rain in inches, baseline runoff in ft³, each treated percentage and central runoff kept out in ft³, and a tree sketch flag. It excludes costs, names, notes and picks. For a hand-drawn brief this file contains the exact location. Only give it to someone who should see the coordinates.

## New York

[City to Site](https://phaseroot.vercel.app/open-cities/index.html) uses the [New York coverage record](https://github.com/william-wei-zhu/opencities/blob/fdffa6683d74d0fbd08d3e35174d580abc916b67/places/us/new-york/place.json). The [Madison Street reference](../../../public/open-cities/places.json) is OpenStreetMap way [325008928](https://www.openstreetmap.org/way/325008928) v6. Its vertices are in longitude, latitude order. The camera and drawing tool use the same public center. The entire reference falls within the published 7.8 km reach. The Flushing reference lies outside it. Keep their sources and assumptions separate.

- The diagram and coordinates are [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). OpenCities retains the in-view credits for terrain, NYC buildings, trees and imagery. Keep the [upstream data notices](https://github.com/william-wei-zhu/opencities/blob/main/DATA-LICENSE.md) and the independent 2016 NYC aerial credit with the Queens study.
- The New York frame can run scripts only in its opaque sandbox. It receives no data from the parent. It loads a live module and chunks from OpenCities, which may change. Its content security policy restricts those paths and checks the local controller's script hash. That hash does not pin remote code. A failed connection leaves the site cards usable.
- After editing the inline controller, review the change and update the script hash in the frame policy. Run `node --test tests/open-cities-preview.check.mjs`. In a fresh browser try rotation, a return to Madison Street, zoom, day and night, then close and reopen. With the viewer host blocked, both field tools should still open.
- The Madison Street handoff centers the existing satellite map. It does not geocode a visitor's address, supply a boundary or start any ground-record lookups. Opening the drawing tool requests Esri imagery. Only submit an outline after checking the lot and reviewing the location disclosure there.
