/** Sequential ramps, one hue each, dark (low) → light (high) on the dark plate. */
const RAMPS: Record<"ndvi" | "ndmi", { stops: Array<[number, [number, number, number]]>; domain: [number, number] }> = {
  ndvi: {
    domain: [0.1, 0.9],
    stops: [
      [0, [44, 48, 30]],
      [0.5, [112, 140, 58]],
      [1, [214, 232, 160]],
    ],
  },
  ndmi: {
    domain: [-0.2, 0.4],
    stops: [
      [0, [32, 44, 52]],
      [0.5, [42, 120, 150]],
      [1, [170, 224, 240]],
    ],
  },
};

export function ramp(kind: "ndvi" | "ndmi", v: number): [number, number, number] {
  const { stops, domain } = RAMPS[kind];
  const t = Math.min(1, Math.max(0, (v - domain[0]) / (domain[1] - domain[0])));
  for (let i = 1; i < stops.length; i += 1) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      const k = (t - t0) / (t1 - t0);
      return [0, 1, 2].map((j) => Math.round(c0[j] + k * (c1[j] - c0[j]))) as [number, number, number];
    }
  }
  return stops[stops.length - 1][1];
}

export function rampCss(kind: "ndvi" | "ndmi") {
  return `linear-gradient(90deg, ${RAMPS[kind].stops.map(([t, c]) => `rgb(${c.join(",")}) ${t * 100}%`).join(", ")})`;
}

export function rampDomain(kind: "ndvi" | "ndmi") {
  return RAMPS[kind].domain;
}

