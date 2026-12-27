# Correcting an outline without starting again

Status: approved in conversation, 2026-12-27.

**Why.** A brief is only as good as its outline, and few people mark one right
first time. Walking the flow with a real lot showed that corrections make it worse:

- A click on a side, to add a missed corner, joined the new corner to the end.
  The outline folded over itself and Compare options was disabled.
- Undo after a drag deleted the last corner and left the drag. The lot went from
  14,900 to 9,210 ft² and still looked valid.
- A single corner could be removed only with a keyboard.
- On a phone the brief starts about 1,360 px down, below the Print button.

**What changes**

- *Tap a side to add a corner there.* Taps elsewhere add the next corner, as before.
- *Undo reverses the last change*: a corner added, moved or removed, or Start over.
  One drag is one change.
- *Tap a corner to select it.* "Remove corner" then takes the place of Start over,
  beside Undo.
- *"See the brief"* near the top of the page when the brief is stacked under its controls.

**Not included.** Any calculated number, the printed sheet, the look of the site,
the Map studio, and NOAA design storms (they need a server function, because
NOAA's service sends no permission for browsers).

**Approaches**

1. *Fix it on the page people already use* (chosen). No new step to learn.
2. *A separate editing mode.* More room for tools, but another step and a second
   set of rules for the same map.
3. *A handle at the middle of every side.* Easier to notice, but it doubles the
   dots over the pavement being traced and crowds short sides on a phone.

**Calls made while building**

- A tap counts as on a side within 12 px, or 24 px when adding it to the end would
  make sides cross. Taps beside an existing corner still add the next corner, so
  a small jog can be drawn.
- Undo has nothing to reverse after a reload or on a reopened brief. It used to
  delete a corner there.
