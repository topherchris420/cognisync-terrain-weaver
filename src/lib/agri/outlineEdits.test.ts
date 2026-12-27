import { describe, expect, it } from "vitest";
import { addCorner, editOutline, startOutline, undoOutline } from "./outlineEdits";
import type { LngLat } from "./siteBrief";

/** One pixel is a millionth of a degree, with y down the screen. */
const project = ([lng, lat]: LngLat) => ({ x: lng * 1e6, y: -lat * 1e6 });
const at = (x: number, y: number): LngLat => [x / 1e6, -y / 1e6];
/** 200 px wide, 120 px high, clockwise from the top left. */
const LOT = [at(0, 0), at(200, 0), at(200, 120), at(0, 120)];

describe("adding a corner", () => {
  it.each([
    ["on the side", at(100, 0)],
    ["just inside it", at(100, 10)],
    ["outside it, by the width of a finger", at(100, -20)],
  ])("puts a tap %s between that side’s corners", (_, tap) => {
    expect(addCorner(LOT, tap, project)).toEqual([LOT[0], tap, ...LOT.slice(1)]);
  });

  it("adds the next corner for a tap in the open", () => {
    expect(addCorner(LOT, at(60, 60), project)).toEqual([...LOT, at(60, 60)]);
    expect(addCorner(LOT, at(-40, 60), project)).toEqual([...LOT, at(-40, 60)]);
  });

  it("does not guess at a tap far from every side, even when sides then cross", () => {
    expect(addCorner(LOT, at(100, -60), project)).toEqual([...LOT, at(100, -60)]);
  });

  it("lets a small jog beside the last corner be drawn", () => {
    const three = LOT.slice(0, 3);
    expect(addCorner(three, at(193, 121), project)).toEqual([...three, at(193, 121)]);
    expect(addCorner(three, at(207, 119), project)).toEqual([...three, at(207, 119)]);
  });

  it("has no side to split until there are three corners", () => {
    const two = LOT.slice(0, 2);
    expect(addCorner(two, at(100, 0), project)).toEqual([...two, at(100, 0)]);
  });
});

describe("undoing", () => {
  const moved = (x: number) => [LOT[0], at(x, -30), LOT[2], LOT[3]];

  it("takes back a whole drag, and no corner with it", () => {
    let o = startOutline(LOT);
    for (const x of [205, 220, 240]) o = editOutline(o, moved(x), "drag-1");
    expect(o.corners).toEqual(moved(240));
    expect(undoOutline(o).corners).toEqual(LOT);
  });

  it("keeps separate drags apart, also after an undo", () => {
    let o = editOutline(startOutline(LOT), moved(205), "drag-1");
    o = editOutline(o, moved(240), "drag-2");
    o = undoOutline(o);
    expect(o.corners).toEqual(moved(205));
    o = editOutline(o, moved(250), "drag-1");
    expect(undoOutline(o).corners).toEqual(moved(205));
  });

  it("has nothing to take back at the start", () => {
    const o = startOutline(LOT);
    expect(undoOutline(o)).toBe(o);
  });

  it("keeps a moved corner selected, but not one that may be gone", () => {
    const o = { ...startOutline(LOT), selected: 1 };
    const after = editOutline(o, moved(205), "drag-1");
    expect(after.selected).toBe(1);
    expect(undoOutline(after).selected).toBeNull();
    expect(editOutline(o, LOT.slice(0, 3)).selected).toBeNull();
  });
});
