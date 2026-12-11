/**
 * Soil texture, hydrologic soil group and erodibility from sand/silt/clay.
 *
 * Inputs typically come from SoilGrids 2.0 (ISRIC), a machine-learning
 * prediction at 250 m, which is a REFERENCE PRODUCT with its own error, not
 * a soil survey of the field. Everything derived here inherits that status.
 */

export type TextureClass =
  | "sand"
  | "loamy sand"
  | "sandy loam"
  | "loam"
  | "silt loam"
  | "silt"
  | "sandy clay loam"
  | "clay loam"
  | "silty clay loam"
  | "sandy clay"
  | "silty clay"
  | "clay";

export interface Texture {
  /** Percent by mass of the fine earth fraction; the three should sum to ~100. */
  sand: number;
  silt: number;
  clay: number;
}

/** Rescales a texture to sum to exactly 100 %, rejecting impossible input. */
export function normalizeTexture(t: Texture): Texture {
  const parts = [t.sand, t.silt, t.clay];
  if (parts.some((v) => !Number.isFinite(v) || v < 0)) throw new RangeError("Texture fractions must be finite and non-negative");
  const total = parts[0] + parts[1] + parts[2];
  if (total < 90 || total > 110) throw new RangeError(`Texture fractions sum to ${total.toFixed(1)} %, not ~100 %`);
  return { sand: (t.sand * 100) / total, silt: (t.silt * 100) / total, clay: (t.clay * 100) / total };
}

/** USDA soil texture class (Soil Survey Manual texture triangle rules). */
export function textureClass(input: Texture): TextureClass {
  const { sand, silt, clay } = normalizeTexture(input);
  if (silt + 1.5 * clay < 15) return "sand";
  if (silt + 2 * clay < 30) return "loamy sand";
  if ((clay >= 7 && clay < 20 && sand > 52) || (clay < 7 && silt < 50)) return "sandy loam";
  if (clay >= 7 && clay < 27 && silt >= 28 && silt < 50 && sand <= 52) return "loam";
  if (silt >= 80 && clay < 12) return "silt";
  if (silt >= 50 && clay < 27) return "silt loam";
  if (clay >= 20 && clay < 35 && silt < 28 && sand > 45) return "sandy clay loam";
  if (clay >= 27 && clay < 40 && sand > 20 && sand <= 45) return "clay loam";
  if (clay >= 27 && clay < 40 && sand <= 20) return "silty clay loam";
  if (clay >= 35 && sand > 45) return "sandy clay";
  if (clay >= 40 && silt >= 40) return "silty clay";
  return "clay";
}

export type HydrologicSoilGroup = "A" | "B" | "C" | "D";

/**
 * Texture → hydrologic soil group, as used by the global HYSOGs250m product
 * (Ross et al. 2018, Scientific Data 5:180091, Table 1, after Hong & Adler
 * 2008). The USDA NEH-630 typical classes put loam, silt loam and silt one
 * group lower (B). The two schemes are returned together so the difference
 * shows up as an uncertainty range, not a hidden choice. Depth to bedrock or
 * to a water table, which can move a soil to D, is not considered.
 */
export function hydrologicSoilGroup(cls: TextureClass): { central: HydrologicSoilGroup; range: [HydrologicSoilGroup, HydrologicSoilGroup] } {
  switch (cls) {
    case "sand":
      return { central: "A", range: ["A", "A"] };
    case "loamy sand":
    case "sandy loam":
      return { central: "B", range: ["A", "B"] };
    case "loam":
    case "silt loam":
    case "silt":
      return { central: "C", range: ["B", "C"] };
    case "sandy clay loam":
      return { central: "C", range: ["C", "C"] };
    case "clay loam":
    case "silty clay loam":
      return { central: "C", range: ["C", "D"] };
    case "sandy clay":
    case "silty clay":
    case "clay":
      return { central: "D", range: ["D", "D"] };
  }
}

/**
 * Soil erodibility K from texture and organic carbon, EPIC formulation
 * (Williams 1995; Neitsch et al., SWAT Theoretical Documentation 2011,
 * eq. 4:1.1.5–4:1.1.9), converted to SI units t·ha·h·ha⁻¹·MJ⁻¹·mm⁻¹ with the
 * factor 0.1317. It estimates K for a bare, tilled soil; it ignores
 * structure, permeability and rock fragments, which the Wischmeier nomograph
 * would use.
 */
export function epicErodibility(input: Texture, organicCarbonPct: number): number {
  const { sand, silt, clay } = normalizeTexture(input);
  const c = Math.max(0, organicCarbonPct);
  const fCsand = 0.2 + 0.3 * Math.exp(-0.256 * sand * (1 - silt / 100));
  const fClSi = silt + clay > 0 ? Math.pow(silt / (clay + silt), 0.3) : 1;
  const fOrgC = 1 - (0.25 * c) / (c + Math.exp(3.72 - 2.95 * c));
  const sn1 = 1 - sand / 100;
  const fHiSand = 1 - (0.7 * sn1) / (sn1 + Math.exp(-5.51 + 22.9 * sn1));
  return 0.1317 * fCsand * fClSi * fOrgC * fHiSand;
}
