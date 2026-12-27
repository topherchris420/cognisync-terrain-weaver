import { z } from "zod";
import { loadFixture, PARKING_FIXTURE_URL, type ParkingData } from "@/lib/agri/fixtures";
import { flushingSite } from "@/lib/agri/parkingFieldBrief";
import { canonicalJson, stableHash } from "@/lib/counterfactual/hashing";
import { sha256 } from "@/lib/sha256";
import { SITE } from "@/lib/site";
import { blankCode, codeSchema, type CodeInput } from "./code";
import { asInputs, KEYS, readDesign, type Design, type Inputs, type Key, type Pattern } from "./design";
import { weatherSchema, type Weather } from "./forecast";
import { blankEvidence, evidenceSchema, type Evidence } from "./infiltration";
import { projectFromParams, type Project } from "./project";
import type { Run } from "./route";
import { stormSchema, type LocalStorm, type Observations } from "./storm";

export interface Draft {
  inputs: Inputs;
  pattern: Pattern;
  weather: Weather | null;
  localStorm: LocalStorm | null;
  code: CodeInput;
  evidence: Evidence;
}

export const newDraft = (p: Project): Draft => ({
  inputs: asInputs(p.initial),
  pattern: "burst",
  weather: null,
  localStorm: null,
  code: blankCode(p.jurisdiction),
  evidence: blankEvidence(),
});

const transient: Key[] = ["rainIn", "durationMin", "availablePct", "blockedPct", "standingIn"];
const layoutFields = KEYS.filter((k) => !transient.includes(k));

/** Shared printed reference to match a site and physical layout across
 * storm runs. This is a convenience identifier, never a signature. */
export function layoutId(p: Project, d: Design) {
  return stableHash({ site: p.id, layout: layoutFields.map((key) => [key, d[key]]) }).slice(-12);
}

/** A layout change is not evidence for the revised layout. Retain entered
 * notes so they can be checked again, but remove all affirmations. */
export function editInputs(draft: Draft, patch: Partial<Inputs>): Draft {
  const inputs = { ...draft.inputs, ...patch };
  const changed = layoutFields.some((k) => inputs[k] !== draft.inputs[k]);
  if (!changed) return { ...draft, inputs };
  const { garden, paving, agreement } = draft.evidence;
  return {
    ...draft,
    inputs,
    code: { ...draft.code, scope: false, authority: { ...draft.code.authority, matches: false } },
    evidence: {
      garden: { ...garden, reviewed: false, asBuilt: false },
      paving: { ...paving, reviewed: false, asBuilt: false },
      agreement: { ...agreement, signed: false },
    },
  };
}

export const MODEL_VERSION = "mannahatta-drainage-v1";
export const MAX_FILE_SIZE = 128 * 1024;
const fileSchema = z.strictObject({
  format: z.literal(MODEL_VERSION),
  siteId: z.string().max(64),
  reopen: z.string().max(4300),
  savedAt: z.iso.datetime(),
  inputs: z.record(z.enum(KEYS), z.string().max(24)),
  pattern: z.enum(["uniform", "burst"]),
  weather: weatherSchema.nullable(),
  localStorm: stormSchema.nullable(),
  code: codeSchema,
  evidence: evidenceSchema,
});

// Detect accidental edits just like the Sites log. Anyone can recompute this
// digest. It is not authentication of an external approval or guarantee.
const savedSchema = fileSchema.extend({ checksum: z.string().regex(/^[0-9a-f]{64}$/) });

export function saveStudy(p: Project, d: Draft, now: Date) {
  const reopen = SITE.appUrl + "/drainage" + (p.query ? "?" + p.query : "");
  const data = fileSchema.parse({ format: MODEL_VERSION, siteId: p.id, reopen, savedAt: now.toISOString(), ...d });
  if (!readDesign(d.inputs, p.areaFt2).design || (data.weather && data.localStorm)) throw new Error("Correct the design before saving.");
  if (!p.site.ring.length && data.weather) throw new Error("A forecast needs a mapped location.");
  const text = JSON.stringify({ ...data, checksum: sha256(canonicalJson(data)) }, null, data.localStorm ? 0 : 2);
  if (new TextEncoder().encode(text).length > MAX_FILE_SIZE) throw new Error("Study exceeds 128 KB.");
  return text;
}

function readFile(text: string) {
  if (text.length > MAX_FILE_SIZE) throw new Error("Choose a drainage file under 128 KB.");
  try {
    const { checksum, ...record } = savedSchema.parse(JSON.parse(text));
    if ((record.weather && record.localStorm) || sha256(canonicalJson(record)) !== checksum) throw new Error("Mismatch");
    const url = new URL(record.reopen);
    if (url.origin !== SITE.appUrl || url.pathname !== "/drainage" || url.username || url.password || url.hash) throw new Error("Invalid link");
    return { record, params: url.searchParams };
  } catch {
    throw new Error("This file is damaged or uses an unsupported drainage format.");
  }
}

/** Only plain inputs can be restored. Never trust a file's answers or links. */
function forProject(p: Project, data: z.infer<typeof fileSchema>): Draft {
  if (data.siteId !== p.id) throw new Error("This file belongs to another outline. Open its original lot before restoring.");
  if (!readDesign(data.inputs, p.areaFt2).design) throw new Error("The saved design has invalid measurements.");
  if (!p.site.ring.length && data.weather) throw new Error("A forecast needs a mapped location.");
  if (p.jurisdiction !== "unknown" && ["dc", "nyc"].includes(data.code.jurisdiction) && data.code.jurisdiction !== p.jurisdiction)
    throw new Error("The saved jurisdiction does not match this example.");
  const { inputs, pattern, weather, localStorm, code, evidence } = data;
  return { inputs, pattern, weather, localStorm, code, evidence };
}

export function restoreStudy(p: Project, text: string): Draft {
  return forProject(p, readFile(text).record);
}

export type SavedStudy = { project: Project; draft: Draft };

/** Rebuild the original lot locally, checking its geometry BEFORE the user
 * opts into switching lots. A document can never choose a URL to fetch. */
export async function inspectStudy(text: string): Promise<SavedStudy> {
  const { record, params } = readFile(text);
  const queens = params.get("lot") === "queens" ? flushingSite(await loadFixture<ParkingData>(PARKING_FIXTURE_URL)) : undefined;
  const project = projectFromParams(params, queens);
  if (!project) throw new Error("The saved outline or starting storm cannot be reconstructed.");
  return { project, draft: forProject(project, record) };
}

/** Numeric columns only. No names, locations, free text or contractual terms. */
export function seriesCsv(run: Run, readings?: Observations) {
  const points = new Map(readings?.samples.map((s) => [s.minute, s]));
  const lines = [
    "minute,cumulative_rain_in,surface_inflow_ft3_s,pipe_outflow_ft3_s,spill_ft3_s,low_point_depth_in,treatment_storage_ft3" +
      (points.size ? ",observed_depth_in,model_minus_observed_in" : ""),
  ];
  for (const s of run.series) {
    const point = points.get(s.minute);
    const row = [s.minute, s.rainIn, s.inflowCfs, s.pipeCfs, s.spillCfs, s.depthIn, s.storedFt3];
    lines.push(
      row.map((x) => Number(x.toFixed(8))).join(",") +
        (points.size ? "," + (point?.observed ?? "") + "," + (point?.difference == null ? "" : Number(point.difference.toFixed(8))) : "")
    );
  }
  return lines.join("\r\n") + "\r\n";
}

export function download(text: string, name: string, type: string) {
  const href = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement("a");
  anchor.download = name;
  anchor.href = href;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 30000);
}
