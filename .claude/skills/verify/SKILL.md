---
name: verify
description: Build, serve, and drive this app in a headless browser to verify changes at the GUI surface.
---

# Verifying cognisync-terrain-weaver

SPA: React + Vite, routes `/` (front page; redirects to `/analyze` when the
query has `lat` and `lng`), `/brief` (outline a lot, compare, print),
`/sites` and `/sites/:id` (saved lots, in `localStorage`),
`/demos` (guided cases and the Queens brief), `/analyze` (the map studio:
MapLibre map + study drawer), `/dashboard` (public feed), `/futures`
(experimental futures lab, linked from the footer), `/tactical` (retired,
explains itself), `*` (404).

## Build & serve

```bash
npm install
npm run build
npm run preview -- --port 4173 --host 127.0.0.1   # MUST pass --host: container has no IPv6, default "::" fails EAFNOSUPPORT
```

## Drive

Use Playwright with the preinstalled Chromium (do NOT `playwright install`):

```js
chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--no-sandbox"] })
```

Flows worth driving:
- `/` and a reopened `/brief?outline=…`: the maplibre vendor chunk should not load (code splitting).
- `/brief?find=<address>` → click corners on the map → Compare options → print. Check `page.pdf({ preferCSSPageSize: true })` is one Letter page and its text matches the sheet. Needs Nominatim, ACIS (`data.rcc-acis.org`), Esri (tiles and `/tilemap/`), USDA (`sdmdataaccess.sc.egov.usda.gov`, POST) and USGS (`elevation.nationalmap.gov`, `epqs.nationalmap.gov`) through `page.route` as below. USGS takes 5–25 s and sometimes answers 502; the brief must still print. One Nominatim request a second at most.
- `/demos/parking-lot/brief`: same sheet from the committed fixture, no network except imagery on "Aerial to mark up".
- `/sites`: Try it with the Queens lot → record checks → propose a change → sign as two different names → reload → download and reopen the file. A file edited by hand must be refused.
- Keys 1–6, H and Ctrl+K act in the Map studio only, and the display modes filter the map, not the page.
- On either brief, the view switch: "Aerial to mark up" (print is disabled until the photograph loads) and "The math" (downloads an .xlsx). "Your own depth" withholds the brief until a depth is typed.
- `/analyze`: preset chips fly the map; after `moveend` the URL syncs to `?lat=&lng=&zoom=` (flyTo animation takes ~5s — wait for it). Deep links restore the view; garbage params fall back to Manhattan default.
- `/analyze` place search: typing must send nothing to Nominatim (its policy bans search-as-you-type); Enter or Search sends one request, and the same words again send none.
- Copy-link button needs `permissions: ["clipboard-read", "clipboard-write"]` on the context.
- `/dashboard`: skeletons → cards, or error+Retry state.
- `/futures`: no network beyond its own three files in `/data/futures/`. Headless
  Chromium draws the model in software, so wait for
  `.fl-table canvas[data-drawn]` and allow about 10 s. The three.js chunk must load
  here and on no other route. Switch futures (the picker must not move), open Make
  your own, move a slider (a future called Yours appears and the URL gains `plan=`
  within about 300 ms), Undo, follow a "Supported" link to its statement in the
  folded evidence, open the dial and turn it, mark a reading and reload. At 390 px
  the model stays pinned. Close each page when done: a moving model keeps the
  software renderer busy and starves the next one.
- Reopen an experiment: export a study (Export → Experiment evidence JSON), then
  choose it from "Open an experiment file" on the intro panel or the Export tab;
  the Overview shows every replay check, and Compare shows "Where the water
  moved" with its map layer. Works offline against the example.

## Environment gotchas

- The headless browser has no external egress here (tile hosts and the
  Supabase host get ERR_CONNECTION_RESET; hung requests are also possible):
  MapView tries Esri for 10s, fails over to EOX Sentinel-2 for 10s, then
  shows "Satellite imagery is unreachable" with a Reconnect button. The
  Analyze button stays disabled until real imagery arrives. The dashboard
  reaches its error state only after ~48s (15s abort timeout × 3 attempts).
  None of this reproduces on a real network.
- To verify actual tile rendering in this sandbox, intercept tile requests
  with `page.route` and fulfill them from Node `fetch` (Node ≥22 with
  `NODE_USE_ENV_PROXY=1` goes through the working proxy).
- Run analysis end-to-end (edge function → Gemini) is NOT verifiable here;
  verify around it.
