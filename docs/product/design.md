# Design: asphalt, paper and an evidence grammar

Status: describes what is built in `src/styles/`, `src/components/demos/` and
`src/lib/agri/evidence.ts`. Each statement points at the code it comes from.

## The site

The site is black, like the pavement it is about. Anything that ends up on a
page is white. One color marks and presses, one is water, one is a proposal.

| Token | Value | Means |
|---|---|---|
| Asphalt | `#000`, slab `#17191a`, rule `#2e3133` | The site |
| Paper | `#fff` | What you print |
| Stripe | `#ffc814` | What you mark, and what you press. Nothing else |
| Water | `#46b4dc` | Water. Nothing else |
| Revision | `#a970d8` | A proposed change |
| Ochre | `#cf9438` | An assumption, a conflict or a problem |
| Good | `hsl(84 45% 58%)` | Less runoff in the Map studio and Studies |

- **Type.** Overpass, drawn from U.S. highway sign lettering, for everything
  including the printed sheet; Overpass Mono for columns of data. Both are
  served from the site (`src/assets/fonts/`, SIL Open Font License), so no
  visitor is sent to a font host.
- **Shape.** Square corners (2 px), thin rules, no decorative gradients, no
  capitals for labels.
- **The front page** is one parking lot in Queens, seen from above, that stays
  put while you scroll: the photograph, the outline, the runoff, the change
  (`LotStory.tsx`). The figures are the brief's own. The photograph is the City
  of New York's 2016 orthoimagery (CC BY 4.0), credited on the image.
- The palette is on `:root` in `src/index.css`, so menus and dialogs share it.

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
