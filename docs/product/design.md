# Design: the field casebook and its evidence grammar

Status: describes what is built in `src/components/demos/`, `src/styles/demos.css`
and `src/lib/agri/evidence.ts`. Each statement points at the code it comes from.

## The idea

The demonstrations read like pages of a field casebook set inside the existing
atlas: a large site plate on the left (aerial or satellite imagery, or a
schematic), and a narrow column of text, figures and controls on the right.
They avoid the stock dashboard of cards and gauges. Every case follows the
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

## Type and colour

- Headings and headline figures: Lora (serif), already used by the atlas.
- Body and controls: Inter.
- Dark ground `#0f1514` with plates `#151e1c` and ink `#ecebe0`.
- Chart palette: vegetation `#86a947`, water `#3aa9c8`, ochre `#c98f2e`,
  revision `#a970d8`. The session that built this checked these against the
  dataviz palette validator for the colour pairs that appear together in a
  chart on the dark plate; that check was not rerun for this document.

## Accessibility and layout

- Visible focus outlines on links, selects and disclosure controls
  (`:focus-visible` rules in `demos.css`).
- Decorative marks are `aria-hidden`; charts and sketches are `role="img"`
  with a text label; sliders link to their hints with `aria-describedby`.
- Back links, choice buttons and selects are at least 44 px tall.
- The two-column case layout stacks below 1024 px, with a further step at
  640 px, and motion is turned off under `prefers-reduced-motion`.

## Not done yet

- No automated accessibility audit (axe or similar) has been run on the demos.
- The map-first workstation itself was not redesigned in this round; the
  demos link into it from the existing start screen.
