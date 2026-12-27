# Brief flow: from an address to a page, on a phone too

Status: approved in conversation, 2026-12-27.

**Why.** The pilot asks whether somebody can get from an address to a printed
page in five minutes ([field-brief-pilot.md](../../product/field-brief-pilot.md)).
Walking the flow at 390 px showed where that breaks: the corner count, area,
warnings, Undo and Compare sit below the map, off screen; the brief then opens
735 px down the page; and corners are lost on reload or a tap on the menu.

**What changes**

- *Marking on a phone (860 px and under).* A bar stays at the bottom of the
  screen with the outline's state, Undo, Start over and Compare options.
  Warnings appear there. Desktop keeps its layout.
- *After an address is found.* A note on the map says to mark each corner of the
  pavement, in order. It goes after the first corner.
- *Opening the brief.* It starts at the top. Back still returns to the drawing.
- *Unfinished outlines.* They survive a reload or a visit to another page in the
  same tab, and go when the tab closes. Start over can be undone.
- *Map studio.* Zoom and locate icons become readable.

**Not included.** Any other Map studio change, the look of the site, the printed
sheet, and every number the brief calculates.

**Approaches**

1. *Fix the flow in place* (chosen): same page and components, one new small
   module for the draft. Smallest change that removes each problem.
2. *A step-by-step wizard on phones.* Clearer, but a second flow to maintain, and
   it hides the map while naming the lot.
3. *A full-screen map with a draggable sheet, as in the Map studio.* Most room to
   draw, but it competes with map panning and changes the look.

**Calls made while building**

- The draft lives in `sessionStorage`, which is per tab. `localStorage` would
  leave a client's lot on a shared computer.
- A new address starts clean. Only the same address, or a plain "Start a brief",
  brings the draft back. Edits to a finished brief come back only at that brief.
- The name filled in from an address follows the next address, unless the
  preparer typed one. Otherwise a restored outline could mislabel a new lot.
- The privacy note beside the map mentions the draft.
