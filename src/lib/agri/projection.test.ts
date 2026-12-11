import { describe, expect, it } from "vitest";
import { CLARKE_1866, tmForward, tmInverse, utm, utmFromEpsg, utmZone } from "./projection";

describe("transverse Mercator", () => {
  it("reproduces Snyder's worked example (USGS PP 1395, Clarke 1866)", () => {
    // Snyder (1987) p. 269: φ = 40°30′N, λ = 73°30′W, λ0 = 75°W, k0 = 0.9996.
    const tm = { ellipsoid: CLARKE_1866, lon0: -75, k0: 0.9996, falseEasting: 0, falseNorthing: 0 };
    const [x, y] = tmForward(tm, -73.5, 40.5);
    expect(x).toBeCloseTo(127106.5, 0);
    expect(y).toBeCloseTo(4484124.4, 0);
  });

  // Reference values from PROJ 9 via pyproj (EPSG:4326 → EPSG:326xx/327xx).
  const proj: Array<[number, number, number, number, number]> = [
    [45.56205, 41.88365, 32638, 546632.4243, 4637010.8518], // Tsinandali vineyard
    [-73.83206, 40.7601, 32618, 598581.846, 4512782.4959], // Flushing parking field
    [45.0, 41.0, 32638, 500000.0, 4538757.0619],
    [42.01, 0.5, 32638, 167148.3378, 55340.8795], // far from the central meridian
    [-70.5, -33.4, 32719, 360505.6199, 6303362.2881],
    [13.4, 52.5, 32633, 391390.7313, 5817855.2408],
    [179.9, -60.0, 32760, 661720.7509, 3345043.2801],
    [3.0, 84.0, 32631, 500000.0, 9328093.8306],
  ];

  it.each(proj)("matches PROJ at lon %f lat %f (EPSG:%i) to a millimetre", (lon, lat, epsg, e, n) => {
    const [x, y] = tmForward(utmFromEpsg(epsg), lon, lat);
    expect(Math.abs(x - e)).toBeLessThan(0.001);
    expect(Math.abs(y - n)).toBeLessThan(0.001);
  });

  it.each(proj)("round-trips lon %f lat %f to 1e-9 degrees", (lon, lat, epsg) => {
    const tm = utmFromEpsg(epsg);
    const [x, y] = tmForward(tm, lon, lat);
    const [lon2, lat2] = tmInverse(tm, x, y);
    expect(Math.abs(lon2 - lon)).toBeLessThan(1e-9);
    expect(Math.abs(lat2 - lat)).toBeLessThan(1e-9);
  });

  it("picks zones and rejects non-UTM EPSG codes", () => {
    expect(utmZone(45.56)).toBe(38);
    expect(utmZone(-73.83)).toBe(18);
    expect(utmZone(180)).toBe(60);
    expect(utm(38, "S").falseNorthing).toBe(10_000_000);
    expect(() => utmFromEpsg(4326)).toThrow();
  });
});
