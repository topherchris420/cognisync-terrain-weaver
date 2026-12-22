import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Cell, Row } from "@/lib/xlsx";
import { briefMath, mathWorkbook } from "./briefMath";
import { buildFieldBrief, REFERENCE_SCENARIO, type FieldScenario } from "./parkingFieldBrief";

const fixture = JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8"));
const briefFor = (patch: Partial<FieldScenario>) => {
  const result = buildFieldBrief(fixture, { ...REFERENCE_SCENARIO, ...patch });
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.brief;
};

/** Works the workbook's formulas the way a spreadsheet does, never reading a formula cell's stored value. */
function recalculate(rows: Row[], override: Record<string, number> = {}) {
  const at = (ref: string): Cell | undefined => rows[Number(ref.slice(1)) - 1]?.[ref.charCodeAt(0) - 65];
  const value = (ref: string): number => {
    if (ref in override) return override[ref];
    const cell = at(ref);
    if (!cell || typeof cell.v !== "number") throw new Error(`${ref} is not a number`);
    if (!cell.f) return cell.v;
    const js = cell.f.replace(/\b[A-Z]\d+\b/g, (r) => `value("${r}")`).replace(/\bMIN\(/g, "Math.min(").replace(/\bIF\(/g, "pick(").replace(/\^/g, "**");
    return new Function("value", "pick", `return ${js}`)(value, (test: boolean, a: number, b: number) => (test ? a : b));
  };
  return value;
}

describe("the calculation", () => {
  const scenarios: Array<Partial<FieldScenario>> = [
    {},
    { stormId: "typical", edgesPct: 1, permeablePct: 5 },
    { stormId: "heavy" },
    { stormId: "max", edgesPct: 15, permeablePct: 50 },
    { stormId: "own", ownIn: 4.5, gardenCost: 22 },
    { stormId: "own", ownIn: 0.1, pavingCost: 9.75 },
    { stormId: "own", ownIn: 20 },
  ];
  it.each(scenarios)("in the spreadsheet comes to the brief’s own numbers: %j", (patch) => {
    const rows = mathWorkbook(briefFor(patch));
    const value = recalculate(rows);
    let checked = 0;
    rows.forEach((row, r) =>
      [1, 2].forEach((c) => {
        if (!row[c]?.f) return;
        const [worked, model] = [value(`${"ABC"[c]}${r + 1}`), row[c + 4].v as number];
        expect(Math.abs(worked - model), `${row[0].v}: ${worked} against ${model}`).toBeLessThan(1e-6 * Math.max(1, Math.abs(model)));
        checked++;
      })
    );
    expect(checked).toBeGreaterThan(30);
  });

  it("follows an input that is changed in the spreadsheet", () => {
    const rows = mathWorkbook(briefFor({}));
    const depth = rows.findIndex((r) => r[0]?.v === "Storm depth") + 1;
    const kept = rows.findIndex((r) => r[0]?.v === "Runoff kept out") + 1;
    const changed = mathWorkbook(briefFor({ stormId: "own", ownIn: 3 }));
    expect(recalculate(rows, { [`B${depth}`]: 3 })(`B${kept}`)).toBeCloseTo(changed[kept - 1][1].v as number, 6);
  });

  it("marks every input, says what it is, and carries the boundary and the link", () => {
    const rows = mathWorkbook(briefFor({ stormId: "own", ownIn: 2, ownBasis: "=HYPERLINK(1)" }));
    const words = rows.flat().map((c) => c.v).join("\n");
    expect(words).toContain("Pre-feasibility screening only. Not a drainage design, flood prediction, code-compliance determination, or infiltration guarantee.");
    expect(words).toContain("storm=own&depth=2");
    // Typed text is only ever text.
    expect(rows.flat().filter((c) => typeof c.v === "string" && c.f)).toHaveLength(0);
    for (const row of rows) if (typeof row[1]?.v === "number") expect(Boolean(row[1].f)).toBe(!row[1].style?.endsWith("Input"));
  });

  it("balances: water kept out and water leaving add up to today", () => {
    const get = (id: string) => briefMath(briefFor({ stormId: "max" })).flatMap((s) => s.rows).find((r) => r.id === id)!.values;
    [0, 1].forEach((i) => expect(get("kept")[i] + get("leaving")[i]).toBeCloseTo(get("today")[i], 6));
  });
});
