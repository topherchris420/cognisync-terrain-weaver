/**
 * Spectral indices from Sentinel-2 Level-2A surface reflectance.
 *
 * Every index here is a ratio of observed reflectances: it is a satellite
 * observation transformed by a fixed formula, not a measurement of plant
 * health, yield or disease. The interpretation notes travel with each index
 * so the interface can never present one without its limits.
 */

export type IndexId = "ndvi" | "ndmi" | "ndre" | "savi" | "evi";

/** Sentinel-2 MSI band identifiers used here, with Earth Search asset names. */
export const S2_BANDS = {
  B02: { asset: "blue", name: "Blue", centreNm: 490, resolutionM: 10 },
  B04: { asset: "red", name: "Red", centreNm: 665, resolutionM: 10 },
  B05: { asset: "rededge1", name: "Red edge 1", centreNm: 705, resolutionM: 20 },
  B08: { asset: "nir", name: "NIR (broad)", centreNm: 842, resolutionM: 10 },
  B8A: { asset: "nir08", name: "NIR (narrow)", centreNm: 865, resolutionM: 20 },
  B11: { asset: "swir16", name: "SWIR 1", centreNm: 1610, resolutionM: 20 },
  SCL: { asset: "scl", name: "Scene classification", centreNm: null, resolutionM: 20 },
} as const;

export type S2Band = keyof typeof S2_BANDS;

export interface IndexMeta {
  id: IndexId;
  label: string;
  formula: string;
  bands: S2Band[];
  resolutionM: number;
  reference: string;
  indicates: string;
  doesNotIndicate: string;
}

export const INDEX_META: Record<IndexId, IndexMeta> = {
  ndvi: {
    id: "ndvi",
    label: "NDVI",
    formula: "(B08 − B04) / (B08 + B04)",
    bands: ["B08", "B04"],
    resolutionM: 10,
    reference: "Rouse et al. (1974); Tucker (1979)",
    indicates: "How much green, photosynthetically active vegetation fills the pixel: vine canopy and inter-row cover together.",
    doesNotIndicate:
      "Disease, yield or grape quality. It saturates over dense canopy, mixes vines with inter-row grass in a 10 m pixel, and drops after hedging, leaf removal, mowing or harvest as well as after stress.",
  },
  ndmi: {
    id: "ndmi",
    label: "NDMI",
    formula: "(B8A − B11) / (B8A + B11)",
    bands: ["B8A", "B11"],
    resolutionM: 20,
    reference: "Gao (1996), published as NDWI; called NDMI here to avoid confusion with the open-water NDWI",
    indicates: "Relative water content of the vegetation canopy in the pixel; it falls as leaves and cover crops dry.",
    doesNotIndicate:
      "Soil moisture in the root zone or vine water potential. A drying inter-row cover crop lowers it even when vines are well watered.",
  },
  ndre: {
    id: "ndre",
    label: "NDRE",
    formula: "(B8A − B05) / (B8A + B05)",
    bands: ["B8A", "B05"],
    resolutionM: 20,
    reference: "Gitelson & Merzlyak (1994); Sentinel-2 red-edge formulation",
    indicates: "Canopy chlorophyll content; less prone than NDVI to saturating over dense canopy.",
    doesNotIndicate: "Nitrogen status without field calibration, or any specific nutrient deficiency.",
  },
  savi: {
    id: "savi",
    label: "SAVI",
    formula: "1.5 × (B08 − B04) / (B08 + B04 + 0.5)",
    bands: ["B08", "B04"],
    resolutionM: 10,
    reference: "Huete (1988), L = 0.5",
    indicates: "Green vegetation with reduced sensitivity to bright bare soil, useful early in the season.",
    doesNotIndicate: "Anything NDVI cannot; it changes the soil correction, not the meaning.",
  },
  evi: {
    id: "evi",
    label: "EVI",
    formula: "2.5 × (B08 − B04) / (B08 + 6·B04 − 7.5·B02 + 1)",
    bands: ["B08", "B04", "B02"],
    resolutionM: 10,
    reference: "Huete et al. (2002)",
    indicates: "Green vegetation with corrections for atmosphere and canopy background.",
    doesNotIndicate: "Anything NDVI cannot; the blue band also makes it more sensitive to residual haze.",
  },
};

/**
 * Digital number → surface reflectance.
 *
 * reflectance = DN × scale + offset. Since processing baseline 04.00
 * (25 January 2022) L2A products carry BOA_ADD_OFFSET = −1000 DN, i.e.
 * offset −0.1 with scale 0.0001; earlier products have offset 0. The offset
 * must be decided per scene with sentinel2Offset(), never assumed: applying
 * it to an older or already-shifted scene distorts NDVI badly.
 * DN 0 is nodata.
 */
export function reflectance(dn: number, scale: number, offset: number): number {
  if (!Number.isFinite(dn) || dn === 0) return Number.NaN;
  return dn * scale + offset;
}

export interface OffsetDecision {
  scale: number;
  offset: number;
  /** Why this offset: the metadata's, the baseline default, or already applied to the pixels. */
  basis: "metadata" | "baseline-default" | "already-applied";
  /** Metadata disagreed with the decision (logged in fixture provenance). */
  metadataDisagrees: boolean;
}

/**
 * Decides the offset to add to DN × scale for one Sentinel-2 L2A band.
 *
 * Earth Search v1 marks scenes whose pixels were already shifted by
 * BOA_ADD_OFFSET with `earthsearch:boa_offset_applied: true` (reprocessed
 * and recent items), yet still lists offset −0.1 in raster:bands. Applying it
 * a second time drives dark red reflectance below zero, discards most
 * vegetated pixels and inflates the surviving NDVI. Verified on
 * S2B_38TNM_20230625: field-median red DN 503 (0.05 reflectance; −0.05 if
 * shifted again).
 */
export function sentinel2Offset(
  properties: Record<string, unknown>,
  band: { scale?: number; offset?: number } | undefined
): OffsetDecision {
  const scale = band?.scale ?? 0.0001;
  const pb = Number(properties["s2:processing_baseline"] ?? 0);
  if (properties["earthsearch:boa_offset_applied"] === true) {
    return { scale, offset: 0, basis: "already-applied", metadataDisagrees: (band?.offset ?? 0) !== 0 };
  }
  const expected = pb >= 4 ? -0.1 : 0;
  if (band?.offset === undefined) return { scale, offset: expected, basis: "baseline-default", metadataDisagrees: false };
  return { scale, offset: band.offset, basis: "metadata", metadataDisagrees: band.offset !== expected };
}

/**
 * (a − b) / (a + b), or NaN when either reflectance is non-positive or not
 * finite. Negative reflectance occurs after the PB04.00 offset over very dark
 * targets; a ratio built from it is meaningless and is excluded, not clamped.
 */
export function normalizedDifference(a: number, b: number): number {
  if (!(a > 0) || !(b > 0) || !Number.isFinite(a) || !Number.isFinite(b)) return Number.NaN;
  return (a - b) / (a + b);
}

export function ndvi(nir: number, red: number): number {
  return normalizedDifference(nir, red);
}

export function ndmi(nirNarrow: number, swir1: number): number {
  return normalizedDifference(nirNarrow, swir1);
}

export function ndre(nirNarrow: number, redEdge1: number): number {
  return normalizedDifference(nirNarrow, redEdge1);
}

export function savi(nir: number, red: number, L = 0.5): number {
  if (!(nir > 0) || !(red > 0)) return Number.NaN;
  return ((1 + L) * (nir - red)) / (nir + red + L);
}

export function evi(nir: number, red: number, blue: number): number {
  if (!(nir > 0) || !(red > 0) || !(blue > 0)) return Number.NaN;
  const denominator = nir + 6 * red - 7.5 * blue + 1;
  if (denominator <= 0) return Number.NaN;
  return (2.5 * (nir - red)) / denominator;
}

/**
 * Sentinel-2 L2A scene classification (SCL) values.
 * ESA Sen2Cor; used here only as a pixel mask, never as land cover.
 */
export const SCL_CLASSES: Record<number, string> = {
  0: "No data",
  1: "Saturated or defective",
  2: "Dark area / topographic shadow",
  3: "Cloud shadow",
  4: "Vegetation",
  5: "Not vegetated",
  6: "Water",
  7: "Unclassified",
  8: "Cloud, medium probability",
  9: "Cloud, high probability",
  10: "Thin cirrus",
  11: "Snow or ice",
};

/**
 * Pixels kept for field statistics: vegetation (4) and not-vegetated (5)
 * only. Unclassified (7) is excluded deliberately: over agricultural land it
 * is disproportionately haze and cloud edges. Water (6) inside a vineyard
 * boundary is more likely a misclassified shadow than a pond.
 */
export const SCL_VALID = new Set([4, 5]);

export function isClearPixel(scl: number): boolean {
  return SCL_VALID.has(scl);
}

export interface SampleSummary {
  n: number;
  mean: number;
  median: number;
  p10: number;
  p25: number;
  p75: number;
  p90: number;
}

/** Linear-interpolated quantile of an ascending-sorted array (type 7, as in R and NumPy). */
export function quantileSorted(sorted: ArrayLike<number>, q: number): number {
  const n = sorted.length;
  if (n === 0) return Number.NaN;
  if (n === 1) return sorted[0];
  const h = (n - 1) * Math.min(1, Math.max(0, q));
  const lo = Math.floor(h);
  const hi = Math.min(n - 1, lo + 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

/** Summary of the finite values; non-finite values (masked pixels) are ignored. */
export function summarize(values: ArrayLike<number>): SampleSummary {
  const finite: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    if (Number.isFinite(v)) finite.push(v);
  }
  finite.sort((a, b) => a - b);
  const n = finite.length;
  const mean = n ? finite.reduce((s, v) => s + v, 0) / n : Number.NaN;
  return {
    n,
    mean,
    median: quantileSorted(finite, 0.5),
    p10: quantileSorted(finite, 0.1),
    p25: quantileSorted(finite, 0.25),
    p75: quantileSorted(finite, 0.75),
    p90: quantileSorted(finite, 0.9),
  };
}

/**
 * Index values are stored in fixtures as one byte per pixel so a year of maps
 * stays small. 0 means masked; 1–255 spans [−0.2, 1.0] in steps of
 * 1.2/254 ≈ 0.0047, finer than Sentinel-2's radiometric noise in NDVI.
 */
export const INDEX_CODEC = { min: -0.2, max: 1.0, levels: 254 } as const;

export function encodeIndex(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.min(INDEX_CODEC.max, Math.max(INDEX_CODEC.min, value));
  return 1 + Math.round(((clamped - INDEX_CODEC.min) / (INDEX_CODEC.max - INDEX_CODEC.min)) * INDEX_CODEC.levels);
}

export function decodeIndex(code: number): number {
  if (!(code >= 1 && code <= 255)) return Number.NaN;
  return INDEX_CODEC.min + ((code - 1) / INDEX_CODEC.levels) * (INDEX_CODEC.max - INDEX_CODEC.min);
}
