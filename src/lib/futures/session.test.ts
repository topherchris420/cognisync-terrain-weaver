import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { planFor, readView, type Choice } from "./link";
import { normalizePlan, type FuturePlan } from "./model";
import { openSession, reduce, type LabAction, type LabSession } from "./session";
import type { FuturesBaseline } from "./types";

const baseline = JSON.parse(readFileSync("public/data/futures/baseline.json", "utf8")) as FuturesBaseline;
const open = (query = "") => openSession(readView(new URLSearchParams(query), baseline));
const run = (from: LabSession, ...actions: LabAction[]) => actions.reduce(reduce, from);
/** What a slider does: changes one thing about the plan on the table. */
const slide = (s: LabSession, key: keyof FuturePlan, value: number) =>
  reduce(s, { type: "plan", key, plan: normalizePlan({ ...planFor(s.view.choice, s.view.yours, baseline), [key]: value }, baseline) });
const choose = (choice: Choice): LabAction => ({ type: "choose", choice });

describe("the visitor's plan", () => {
  it("joins the table as soon as something is moved", () => {
    const s = slide(run(open(), choose("sponge")), "rampsPct", 50);
    expect(s.view.choice).toBe("yours");
    expect(s.view.yours).toMatchObject({ rampsPct: 50, curbRainPct: 60 });
    expect(s.base).toBe("sponge");
    expect(s.replaced).toBe(false);
  });

  it("undoes one move of a slider at a time, however many steps it took", () => {
    let s = slide(slide(slide(open(), "curbRainPct", 5), "curbRainPct", 10), "curbRainPct", 15);
    s = slide(reduce(s, { type: "rest" }), "curbRainPct", 40);
    s = slide(s, "rampsPct", 20);
    s = reduce(s, { type: "undo" });
    expect(s.view.yours).toMatchObject({ curbRainPct: 40, rampsPct: 0 });
    s = reduce(s, { type: "undo" });
    expect(s.view.yours).toMatchObject({ curbRainPct: 15 });
    s = reduce(s, { type: "undo" });
    expect(s.view).toMatchObject({ choice: "today", yours: null });
    expect(s.past).toHaveLength(0);
    expect(reduce(s, { type: "undo" })).toBe(s);
  });

  it("comes back whole after another future replaced it", () => {
    const mine = slide(slide(open(), "curbRainPct", 20), "gateFt", 15);
    const replaced = slide(run(mine, choose("sponge")), "rampsPct", 25);
    expect(replaced.replaced).toBe(true);
    expect(replaced.view.yours).toMatchObject({ curbRainPct: 60, gateFt: 0 });
    // The rest of the same drag does not hide the warning or lose the way back.
    const dragged = slide(replaced, "rampsPct", 60);
    expect(dragged.replaced).toBe(true);
    const back = reduce(dragged, { type: "undo" });
    expect(back.view).toEqual(mine.view);
    expect(back.base).toBe("today");
    expect(back.replaced).toBe(false);
  });

  it("starts over from the future it began with, and that can be undone", () => {
    const mine = slide(run(open(), choose("door")), "roofWhitePct", 80);
    const over = reduce(mine, { type: "startOver" });
    expect(over.view).toMatchObject({ choice: "door", yours: null });
    expect(reduce(over, { type: "undo" }).view).toEqual(mine.view);
  });

  it("starts over from today when it came from a link", () => {
    const s = open("future=yours&plan=20-20-30-30-50-3-50-15");
    expect(reduce(s, { type: "startOver" }).view).toMatchObject({ choice: "today", yours: null });
    expect(reduce(open(), { type: "startOver" }).past).toHaveLength(0);
  });

  it("does not count a push past the curb there is", () => {
    const full = slide(run(open(), choose("sponge")), "curbWalkPct", 40);
    expect(slide(reduce(full, { type: "rest" }), "curbWalkPct", 75).past).toHaveLength(full.past.length);
  });

  it("keeps the weather apart from the plan", () => {
    const s = run(slide(open(), "curbRainPct", 30), { type: "stress", stress: { sea: "ordinary", rainIn: 1 } }, { type: "undo" });
    expect(s.view).toMatchObject({ choice: "today", stress: { sea: "ordinary", rainIn: 1 } });
  });

  it("forgets its steps when the address shows something else", () => {
    const s = reduce(slide(open(), "curbRainPct", 30), { type: "open", view: open("future=gate").view });
    expect(s).toEqual(open("future=gate"));
  });
});
