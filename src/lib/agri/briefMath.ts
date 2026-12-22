/**
 * The brief's arithmetic, step by step in U.S. units, for an engineer to check.
 *
 * Every value here is read from the brief, which got it from ./gi. The
 * spreadsheet formulas beside them are a second statement of the same method,
 * and a test evaluates them and compares: if the two ever part, it fails.
 */

import { downloadTextFile, exportFilename } from "@/lib/geo";
import { SITE } from "@/lib/site";
import { workbook, type Cell, type Row } from "@/lib/xlsx";
import { IMPERVIOUS_CN, SQ_FT_PER_M2 } from "./gi";
import { briefQuery, type FieldBrief, type FieldOption } from "./parkingFieldBrief";
import { curveNumberRunoffMm, MM_PER_INCH, retentionMm } from "./runoff";

const FT3_PER_M3 = SQ_FT_PER_M2 / 0.3048;

export interface MathRow {
  id: string;
  label: string;
  unit: "ft²" | "in" | "ft³" | "$" | "$/ft²" | "" | "%" | "ft²/ft²";
  values: [number, number];
  /** How to get it, in words and symbols. */
  how: string;
  /** Spreadsheet formula. `r("area")` is that row's cell in the same column. Absent for inputs. */
  excel?: (r: (id: string) => string) => string;
}

export interface MathSection {
  title: string;
  rows: MathRow[];
}

export function briefMath(brief: FieldBrief): MathSection[] {
  const { site, storm, options } = brief;
  const each = (f: (o: FieldOption) => number): [number, number] => [f(options[0]), f(options[1])];
  const both = (v: number): [number, number] => [v, v];
  const s = retentionMm(IMPERVIOUS_CN) / MM_PER_INCH;
  const inches = (m: number) => (m * 1000) / MM_PER_INCH;
  const usdPerFt2 = (v: number) => v / SQ_FT_PER_M2;
  const leaving = (r: (id: string) => string, storage: string) => `${r("untreated")}*${r("q")}/12+${r("inflow")}-MIN(${r("inflow")},${storage})`;
  const costs = options.map((o) => (o.costBasis === "own" ? "entered by the preparer" : "published U.S. range"));
  const costFrom = costs[0] === costs[1] ? costs[0] : `rain garden ${costs[0]}; paving ${costs[1]}`;

  return [
    {
      title: "Inputs",
      rows: [
        { id: "area", label: "Lot area", unit: "ft²", values: both(site.areaM2 * SQ_FT_PER_M2), how: `A, ${site.outlineBasis}` },
        { id: "p", label: "Storm depth", unit: "in", values: both(storm.mm / MM_PER_INCH), how: `P, ${storm.detail}` },
        { id: "cn", label: "Curve number", unit: "", values: both(IMPERVIOUS_CN), how: "CN, TR-55 for impervious surfaces" },
        { id: "share", label: "Share of the lot changed", unit: "%", values: each((o) => o.allocation.footprintShare), how: "set by the preparer" },
        { id: "loading", label: "Asphalt sent to each ft² of practice", unit: "ft²/ft²", values: each((o) => o.allocation.loadingRatio), how: "assumed; grades and inlets decide the real figure" },
        { id: "depth", label: "Storage depth, central", unit: "in", values: each((o) => inches(o.storageDepthM.central)), how: "ponding plus pore space; published design range" },
        { id: "depthLow", label: "Storage depth, low", unit: "in", values: each((o) => inches(o.storageDepthM.low)), how: "" },
        { id: "depthHigh", label: "Storage depth, high", unit: "in", values: each((o) => inches(o.storageDepthM.high)), how: "" },
        { id: "unit", label: "Unit cost, central", unit: "$/ft²", values: each((o) => usdPerFt2(o.unitCostPerM2.central)), how: `construction only; ${costFrom}` },
        { id: "unitLow", label: "Unit cost, low", unit: "$/ft²", values: each((o) => usdPerFt2(o.unitCostPerM2.low)), how: "" },
        { id: "unitHigh", label: "Unit cost, high", unit: "$/ft²", values: each((o) => usdPerFt2(o.unitCostPerM2.high)), how: "" },
      ],
    },
    {
      title: "Runoff depth",
      rows: [
        { id: "s", label: "Potential retention", unit: "in", values: both(s), how: "S = 1000 ÷ CN − 10", excel: (r) => `1000/${r("cn")}-10` },
        { id: "ia", label: "Initial abstraction", unit: "in", values: both(0.2 * s), how: "Ia = 0.2 × S", excel: (r) => `0.2*${r("s")}` },
        {
          id: "q",
          label: "Runoff from asphalt",
          unit: "in",
          values: both(curveNumberRunoffMm(storm.mm, IMPERVIOUS_CN) / MM_PER_INCH),
          how: "Q = (P − Ia)² ÷ (P − Ia + S)",
          excel: (r) => `IF(${r("p")}>${r("ia")},(${r("p")}-${r("ia")})^2/(${r("p")}-${r("ia")}+${r("s")}),0)`,
        },
      ],
    },
    {
      title: "Areas",
      rows: [
        { id: "foot", label: "Footprint", unit: "ft²", values: each((o) => o.footprintM2 * SQ_FT_PER_M2), how: "A × share", excel: (r) => `${r("area")}*${r("share")}` },
        {
          id: "drain",
          label: "Asphalt draining to it",
          unit: "ft²",
          values: each((o) => o.contributingM2 * SQ_FT_PER_M2),
          how: "footprint × loading, up to the asphalt left",
          excel: (r) => `MIN(${r("area")}-${r("foot")},${r("foot")}*${r("loading")})`,
        },
        { id: "untreated", label: "Asphalt draining past it", unit: "ft²", values: each((o) => o.untreatedM2 * SQ_FT_PER_M2), how: "the rest of the lot", excel: (r) => `${r("area")}-${r("foot")}-${r("drain")}` },
      ],
    },
    {
      title: "Volumes",
      rows: [
        { id: "today", label: "Runoff leaving today", unit: "ft³", values: both(brief.baseline * FT3_PER_M3), how: "A × Q ÷ 12", excel: (r) => `${r("area")}*${r("q")}/12` },
        {
          id: "inflow",
          label: "Water reaching the practice",
          unit: "ft³",
          values: each((o) => o.inflowM3 * FT3_PER_M3),
          how: "(asphalt draining to it × Q + footprint × P) ÷ 12",
          excel: (r) => `(${r("drain")}*${r("q")}+${r("foot")}*${r("p")})/12`,
        },
        { id: "storage", label: "Room to store it", unit: "ft³", values: each((o) => o.storageM3 * FT3_PER_M3), how: "footprint × storage depth ÷ 12", excel: (r) => `${r("foot")}*${r("depth")}/12` },
        { id: "held", label: "Water held", unit: "ft³", values: each((o) => o.heldM3 * FT3_PER_M3), how: "the smaller of the two", excel: (r) => `MIN(${r("inflow")},${r("storage")})` },
        {
          id: "leaving",
          label: "Runoff leaving with the option",
          unit: "ft³",
          values: each((o) => o.central * FT3_PER_M3),
          how: "asphalt draining past × Q ÷ 12, plus overflow",
          excel: (r) => leaving(r, r("storage")),
        },
        { id: "kept", label: "Runoff kept out", unit: "ft³", values: each((o) => (brief.baseline - o.central) * FT3_PER_M3), how: "today less with the option", excel: (r) => `${r("today")}-${r("leaving")}` },
        { id: "keptShare", label: "Share kept out", unit: "%", values: each((o) => 1 - o.central / brief.baseline), how: "", excel: (r) => `${r("kept")}/${r("today")}` },
        {
          id: "keptLow",
          label: "Kept out at low storage",
          unit: "ft³",
          values: each((o) => (brief.baseline - o.upper) * FT3_PER_M3),
          how: "same steps, low storage depth",
          excel: (r) => `${r("today")}-(${leaving(r, `${r("foot")}*${r("depthLow")}/12`)})`,
        },
        {
          id: "keptHigh",
          label: "Kept out at high storage",
          unit: "ft³",
          values: each((o) => (brief.baseline - o.lower) * FT3_PER_M3),
          how: "same steps, high storage depth",
          excel: (r) => `${r("today")}-(${leaving(r, `${r("foot")}*${r("depthHigh")}/12`)})`,
        },
      ],
    },
    {
      title: "Construction cost",
      rows: (
        [
          ["cost", "Central", "unit", "central"],
          ["costLow", "Low", "unitLow", "low"],
          ["costHigh", "High", "unitHigh", "high"],
        ] as const
      ).map(([id, label, unit, which]) => ({ id, label, unit: "$" as const, values: each((o) => o.cost[which]), how: "footprint × unit cost", excel: (r) => `${r("foot")}*${r(unit)}` })),
    },
  ];
}

const DIGITS: Record<MathRow["unit"], number> = { "ft²": 0, in: 3, "ft³": 0, $: 0, "$/ft²": 2, "": 0, "%": 0, "ft²/ft²": 1 };

export function formatMath(value: number, unit: MathRow["unit"]): string {
  const n = (unit === "%" ? value * 100 : value).toLocaleString("en-US", { minimumFractionDigits: DIGITS[unit], maximumFractionDigits: DIGITS[unit] });
  return unit === "%" ? `${n}%` : unit.startsWith("$") ? `$${n}` : n;
}

export const MATH_BOUNDARY = "Pre-feasibility screening only. Not a drainage design, flood prediction, code-compliance determination, or infiltration guarantee.";

/** The same steps as a workbook with live formulas. Blue cells are inputs; change one and the rest follows. */
export function mathWorkbook(brief: FieldBrief): Row[] {
  const sections = briefMath(brief);
  const text = (v: string, style?: Cell["style"]): Cell => ({ v, style });
  const head: Row[] = [
    [text(`${brief.site.name}: field brief calculation`, "title")],
    [text(MATH_BOUNDARY, "bold")],
    [text("Blue cells are inputs. Change one and the rest follows. The last two columns are the figures behind the brief, for comparison; they do not change.")],
    [text(`Reopen the brief: ${SITE.appUrl}${brief.site.path}?${briefQuery(brief.site, brief.scenario)}`)],
  ];
  const rowOf = new Map<string, number>();
  let line = head.length;
  for (const section of sections) {
    line += 2;
    for (const row of section.rows) rowOf.set(row.id, ++line);
  }
  const ref = (column: "B" | "C") => (id: string) => `${column}${rowOf.get(id)}`;
  const body = sections.flatMap((section): Row[] => [
    [],
    [text(section.title, "head"), text("Rain garden", "head"), text("Permeable paving", "head"), text("Unit", "head"), text("How", "head"), text("Brief: rain garden", "head"), text("Brief: paving", "head")],
    ...section.rows.map((row): Row => {
      const number: Cell["style"] = row.unit === "%" ? "percent" : row.unit === "in" ? "fine" : row.unit === "$/ft²" ? "cents" : row.unit === "" || row.unit === "ft²/ft²" ? "plain" : "whole";
      const cells = (["B", "C"] as const).map((column, i): Cell => (row.excel ? { v: row.values[i], f: row.excel(ref(column)), style: number } : { v: row.values[i], style: `${number}Input` as Cell["style"] }));
      return [text(row.label), ...cells, text(row.unit === "%" ? "" : row.unit), text(row.how), ...(row.excel ? row.values.map((v): Cell => ({ v, style: number })) : [])];
    }),
  ]);
  return [...head, ...body];
}

const COLUMN_WIDTHS = [36, 16, 18, 9, 60, 18, 16];

export function downloadMath(brief: FieldBrief): void {
  downloadTextFile(
    exportFilename("field-brief-calculation", "xlsx"),
    workbook("Calculation", mathWorkbook(brief), COLUMN_WIDTHS),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
}
