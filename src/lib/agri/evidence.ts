/**
 * Plain-language evidence labels for the guided demonstrations. Each label
 * maps onto the instrument's evidence hierarchy (src/lib/evidence/status.ts)
 * so the demos and the workstation never disagree about what a number is.
 */

import type { EvidenceStatus, ValidationLevel } from "@/lib/evidence/status";

export type DemoEvidenceKind = "satellite" | "gauge" | "reference" | "model" | "assumption" | "hypothetical" | "illustrative";

export interface DemoEvidenceMeta {
  label: string;
  status: EvidenceStatus;
  means: string;
}

export const DEMO_EVIDENCE: Record<DemoEvidenceKind, DemoEvidenceMeta> = {
  satellite: {
    label: "Satellite observation",
    status: "measured",
    means: "Measured from orbit at 10–20 m. A pixel mixes vine rows, soil and grass, and haze can lower values.",
  },
  gauge: {
    label: "Gauge measurement",
    status: "measured",
    means: "Measured by an instrument on the ground, such as a rain gauge, at one point that may be kilometres away.",
  },
  reference: {
    label: "Reference dataset",
    status: "reference",
    means: "A published map or reanalysis (soil, elevation, weather) with its own error. Not a site survey.",
  },
  model: {
    label: "Model estimate",
    status: "modeled",
    means: "Calculated from the inputs shown with a published method. Not measured at this site.",
  },
  assumption: {
    label: "Assumption",
    status: "assumed",
    means: "A value chosen by the authors from the literature. Change it if you have better local numbers.",
  },
  hypothetical: {
    label: "Hypothetical change",
    status: "counterfactual",
    means: "Describes something that does not exist. It is a what-if, not a forecast.",
  },
  illustrative: {
    label: "Illustrative",
    status: "illustrative",
    means: "A teaching example. It stands for no real place.",
  },
};

/** Validation level shown on every demo: none of them is independently validated. */
export const DEMO_VALIDATION: ValidationLevel = "unvalidated";
