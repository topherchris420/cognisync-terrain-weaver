# Design for the field, the map and the printed brief

Status: describes what is built in `src/styles/`, `src/components/demos/` and
`src/lib/agri/evidence.ts`. Each statement points at the code it comes from.

## The site

Every first-party route uses the ink/paper editorial identity, including
the city-to-site preview, film, guided examples, portfolio, drainage study and
map studio. The reading and screening interfaces keep the existing water,
revision, caution and map-outline colors; color never substitutes for the evidence
label. The printable brief retains its original white paper and functional colors.

| Token | Value | Means |
|---|---|---|
| Ink | `#080c0e`, surface `#121b1d`, rule `#36494c` | Navigation and work surfaces |
| Text | `#f7f9f6`, muted `#bdc9c9` | Text on ink |
| Action | `#7be4e9` on ink, `#14676e` on paper | Editorial headings, links and primary navigation |
| Reading paper | `#f5f7f4` | Casebook and editorial sections |
| Print paper | `#fff` | Existing printed brief |
| Stripe | `#ffc814` | Outlines and map/plot controls |
| Water | `#46b4dc` | Water model estimates |
| Revision | `#a970d8` | A proposed change |
| Ochre | `#cf9438` | An assumption, a conflict or a problem |
| Good | `hsl(84 45% 58%)` | Less runoff in the Map studio and Studies |

- **Type.** Overpass Mono sets editorial headings and instrument labels;
  Overpass remains the body, controls, map labels and printed sheet typeface.
  The unchanged local font files and SIL Open Font License live in
  `public/fonts/` so the static first-party pages load the same fonts.
- **Shape.** Square corners, thin rules, and contrasting ink/paper sections.
  A shaded background keeps text readable over the aerial.
- **The front page** pairs address search with a direct link to the Queens
  brief, and equal New York and Washington, DC links. The scroll-controlled
  Queens aerial, outline, storm and intervention use the existing brief
  figures and City of New York 2016 orthoimagery (CC BY 4.0), credited on the image.
- `public/brand.css` holds shared identity tokens. `src/styles/site.css`
  maps them onto shared navigation and reading surfaces; route styles retain
  functional evidence colors, responsive behavior and print rules.
- The sandboxed OpenCities frame uses local system fonts and matching neutral
  colors without any change to its script, CSP, sandbox or data requests.

## The guided cases

Each case has a large site plate on the left (aerial or satellite imagery, or a
schematic), and a narrow column of text, figures and controls on the right.
Every case follows the
same three steps, **Understand → Transform → Compare** (`Step` in
`DemoKit.tsx`), and ends by saying how reliable the result is and what
decision it could support.

## Evidence grammar

Every number carries a small mark that says what kind of number it is
(`Evidence` in `DemoKit.tsx`, labels in `src/lib/agri/evidence.ts`). The labels
map onto the workstation's own evidence hierarchy (`src/lib/evidence/status.ts`),
so the demos and the workstation never describe the same number differently.

| Mark | Kind | What it means to the reader |
|---|---|---|
| Solid ink dot | Satellite observation | Measured from orbit at 10–20 m; a pixel mixes rows, soil and grass |
| Ink ring | Gauge measurement | Measured on the ground at one point, possibly kilometres away |
| Half-filled ring | Reference dataset | A published map or reanalysis with its own error, not a site survey |
| Water-blue square | Model estimate | Calculated with a published method, not measured here |
| Ochre diamond | Assumption | A literature value chosen by the authors; replace it with local numbers |
| Dashed purple outline | Hypothetical change | Something that does not exist; a what-if, not a forecast |
| Dotted ring | Illustrative | A teaching example that stands for no real place |

Colour follows cartographic convention (comment at the top of `demos.css`):
ink for what was observed, water blue for model estimates, ochre for
assumptions, and **revision purple** for what does not exist. Purple comes
from the USGS photorevision practice of overprinting unchecked map changes in
purple, which is the same honesty the demos need for proposed interventions.
Shape repeats the meaning so the marks still read without colour.

Every case page also carries a dashed "Demonstration" box under the title
(`CaseShell`), stating the validation level (`unvalidated`) and that the
result is for deciding what to look at next, not a finding.

## Numbers

`src/lib/agri/format.ts` refuses false precision: results are rounded to two
significant figures by default and shown as a central value with its range,
for example "1,200 (900–1,600)". A range that collapses after rounding is
shown as one value. Unit tests cover this (`format.test.ts`).

## Accessibility and layout

- Visible focus outlines on links, selects and disclosure controls
  (`:focus-visible` rules in `demos.css`).
- Decorative marks are `aria-hidden`; charts and sketches are `role="img"`
  with a text label; sliders link to their hints with `aria-describedby`.
- Back links, choice buttons and selects are at least 44 px tall.
- The two-column case layout stacks below 1024 px, with a further step at
  640 px, and motion is turned off under `prefers-reduced-motion`.

- An axe audit (WCAG 2.2 AA and best practice) of every page at 1440 and 390 px
  found no open issues. It cannot judge reading order, wording or how a screen
  reader sounds.

## Not done yet

- No one has used the site with a screen reader.
- The Map studio has the new look but its layout was not rethought.
