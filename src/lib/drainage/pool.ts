import type { Design } from "./design";

/**
 * A surveyed low point (or a hypothetical one). Its water surface increases
 * linearly from bottom area B to area A at the crest H. Integrating area gives
 * V(h) = (B h + (A − B) h² / (2H)) / 12, with h and H in inches.
 * B = A recovers a constant-area pool. B = 0 is a wedge-shaped depression.
 */
export function lowPoint(d: Design, lotFt2: number) {
  const fullArea = (lotFt2 * d.poolPct) / 100;
  const bottomArea = (fullArea * d.poolBasePct) / 100;
  const increase = (fullArea - bottomArea) / d.crestIn;
  const volumeAt = (inches: number) => ((bottomArea + (increase * inches) / 2) * inches) / 12;
  const crest = volumeAt(d.crestIn);
  // Rationalized positive quadratic root works for both sloping and vertical
  // sides, including a tiny wet area over an almost-flat base.
  const depthAt = (waterFt3: number) => {
    if (waterFt3 <= 0) return 0;
    if (waterFt3 >= crest) return d.crestIn;
    const v = waterFt3 * 12;
    return (2 * v) / (bottomArea + Math.sqrt(bottomArea ** 2 + 2 * increase * v));
  };
  return {
    fullArea,
    bottomArea,
    initial: volumeAt(d.standingIn),
    threshold: volumeAt(d.alertIn),
    crest,
    volumeAt,
    depthAt,
  };
}
