/**
 * Universal Transverse Mercator, forward and inverse.
 *
 * Sentinel-2 L2A tiles are delivered in UTM (the Kakheti field is in zone 38N,
 * EPSG:32638); field boundaries arrive in WGS 84 longitude/latitude. Getting
 * this transformation wrong by even one 10 m pixel would shift every field
 * statistic onto a neighbour's land, so it is implemented here explicitly and
 * tested against a published worked example and against PROJ.
 *
 * Method: Krüger's series to sixth order in the third flattening n, as given
 * by Karney (2011), "Transverse Mercator with an accuracy of a few
 * nanometers", J. Geodesy 85:475–485. Within a UTM zone the series error is
 * far below a millimetre — negligible against a 10 m pixel.
 */

export interface Ellipsoid {
  /** Semi-major axis, metres. */
  a: number;
  /** Flattening. */
  f: number;
}

export const WGS84: Ellipsoid = { a: 6378137, f: 1 / 298.257223563 };
/** Clarke 1866, used only to reproduce Snyder's published worked example. */
export const CLARKE_1866: Ellipsoid = { a: 6378206.4, f: 1 / 294.978698214 };

export interface TransverseMercator {
  ellipsoid: Ellipsoid;
  /** Central meridian, degrees. */
  lon0: number;
  /** Scale on the central meridian. */
  k0: number;
  /** False easting, metres. */
  falseEasting: number;
  /** False northing, metres. */
  falseNorthing: number;
}

const DEG = Math.PI / 180;

interface Series {
  A: number;
  alpha: number[];
  beta: number[];
  e: number;
}

const seriesCache = new Map<string, Series>();

function series(ellipsoid: Ellipsoid): Series {
  const key = `${ellipsoid.a}:${ellipsoid.f}`;
  const cached = seriesCache.get(key);
  if (cached) return cached;
  const { a, f } = ellipsoid;
  const n = f / (2 - f);
  const n2 = n * n, n3 = n2 * n, n4 = n3 * n, n5 = n4 * n, n6 = n5 * n;
  const A = (a / (1 + n)) * (1 + n2 / 4 + n4 / 64 + n6 / 256);
  const alpha = [
    n / 2 - (2 * n2) / 3 + (5 * n3) / 16 + (41 * n4) / 180 - (127 * n5) / 288 + (7891 * n6) / 37800,
    (13 * n2) / 48 - (3 * n3) / 5 + (557 * n4) / 1440 + (281 * n5) / 630 - (1983433 * n6) / 1935360,
    (61 * n3) / 240 - (103 * n4) / 140 + (15061 * n5) / 26880 + (167603 * n6) / 181440,
    (49561 * n4) / 161280 - (179 * n5) / 168 + (6601661 * n6) / 7257600,
    (34729 * n5) / 80640 - (3418889 * n6) / 1995840,
    (212378941 * n6) / 319334400,
  ];
  const beta = [
    n / 2 - (2 * n2) / 3 + (37 * n3) / 96 - n4 / 360 - (81 * n5) / 512 + (96199 * n6) / 604800,
    n2 / 48 + n3 / 15 - (437 * n4) / 1440 + (46 * n5) / 105 - (1118711 * n6) / 3870720,
    (17 * n3) / 480 - (37 * n4) / 840 - (209 * n5) / 4480 + (5569 * n6) / 90720,
    (4397 * n4) / 161280 - (11 * n5) / 504 - (830251 * n6) / 7257600,
    (4583 * n5) / 161280 - (108847 * n6) / 3991680,
    (20648693 * n6) / 638668800,
  ];
  const e = Math.sqrt(f * (2 - f));
  const result = { A, alpha, beta, e };
  seriesCache.set(key, result);
  return result;
}

/** Longitude/latitude (degrees) → easting/northing (metres). */
export function tmForward(tm: TransverseMercator, lon: number, lat: number): [number, number] {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90) {
    throw new RangeError(`Invalid coordinate ${lon}, ${lat}`);
  }
  const { A, alpha, e } = series(tm.ellipsoid);
  const phi = lat * DEG;
  let dLon = (lon - tm.lon0) * DEG;
  // Normalize to (−π, π] so a zone near the antimeridian still works.
  dLon = Math.atan2(Math.sin(dLon), Math.cos(dLon));
  const sinPhi = Math.sin(phi);
  const t = Math.sinh(Math.atanh(sinPhi) - e * Math.atanh(e * sinPhi));
  const xiP = Math.atan2(t, Math.cos(dLon));
  const etaP = Math.atanh(Math.sin(dLon) / Math.sqrt(1 + t * t));
  let xi = xiP;
  let eta = etaP;
  for (let j = 1; j <= 6; j += 1) {
    xi += alpha[j - 1] * Math.sin(2 * j * xiP) * Math.cosh(2 * j * etaP);
    eta += alpha[j - 1] * Math.cos(2 * j * xiP) * Math.sinh(2 * j * etaP);
  }
  return [tm.falseEasting + tm.k0 * A * eta, tm.falseNorthing + tm.k0 * A * xi];
}

/** Easting/northing (metres) → longitude/latitude (degrees). */
export function tmInverse(tm: TransverseMercator, easting: number, northing: number): [number, number] {
  const { A, beta, e } = series(tm.ellipsoid);
  const xi = (northing - tm.falseNorthing) / (tm.k0 * A);
  const eta = (easting - tm.falseEasting) / (tm.k0 * A);
  let xiP = xi;
  let etaP = eta;
  for (let j = 1; j <= 6; j += 1) {
    xiP -= beta[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
    etaP -= beta[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
  }
  const tauP = Math.sin(xiP) / Math.sqrt(Math.sinh(etaP) ** 2 + Math.cos(xiP) ** 2);
  const lambda = Math.atan2(Math.sinh(etaP), Math.cos(xiP));
  // Newton iteration for tau = tan(phi) from the conformal tau'.
  const e2 = e * e;
  let tau = tauP;
  for (let i = 0; i < 8; i += 1) {
    const root = Math.sqrt(1 + tau * tau);
    const sigma = Math.sinh(e * Math.atanh((e * tau) / root));
    const tauPi = tau * Math.sqrt(1 + sigma * sigma) - sigma * root;
    const dTau =
      ((tauP - tauPi) / Math.sqrt(1 + tauPi * tauPi)) * ((1 + (1 - e2) * tau * tau) / ((1 - e2) * root));
    tau += dTau;
    if (Math.abs(dTau) < 1e-14) break;
  }
  return [tm.lon0 + lambda / DEG, Math.atan(tau) / DEG];
}

/** The UTM zone (1–60) whose central meridian is nearest a longitude. */
export function utmZone(lon: number): number {
  return Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
}

/** WGS 84 / UTM parameters for a zone and hemisphere (EPSG:326zz north, 327zz south). */
export function utm(zone: number, hemisphere: "N" | "S" = "N"): TransverseMercator {
  if (!Number.isInteger(zone) || zone < 1 || zone > 60) throw new RangeError(`UTM zone ${zone} is not 1–60`);
  return {
    ellipsoid: WGS84,
    lon0: zone * 6 - 183,
    k0: 0.9996,
    falseEasting: 500000,
    falseNorthing: hemisphere === "N" ? 0 : 10000000,
  };
}

/** UTM parameters for an EPSG code of the WGS 84 / UTM family (32601–32660, 32701–32760). */
export function utmFromEpsg(epsg: number): TransverseMercator {
  if (epsg >= 32601 && epsg <= 32660) return utm(epsg - 32600, "N");
  if (epsg >= 32701 && epsg <= 32760) return utm(epsg - 32700, "S");
  throw new RangeError(`EPSG:${epsg} is not a WGS 84 / UTM zone`);
}
