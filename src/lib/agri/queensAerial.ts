/**
 * Where the photograph on the front page sits on the ground, so the lot's
 * mapped outline can be drawn on it. The picture is cut from New York City's
 * 2016 aerial at zoom 20, and its corner is known to the pixel.
 */

const EARTH_RADIUS_M = 6378137;
/** Pixels around the world at zoom 20, 256 to a tile. */
const WORLD_PX = 2 ** 28;

export const AERIAL = { x: 79_162_980, y: 100_879_222, w: 2600, h: 1700 };
export const AERIAL_CREDIT = { text: "City of New York, 2016", href: "https://data.cityofnewyork.us/d/f2kq-825w", licence: "CC BY 4.0", licenceHref: "https://creativecommons.org/licenses/by/4.0/" };

/** The photograph's frame in the coordinates of `lotPlan`: metres from the outline's first corner, y south. */
export function aerialFrame([lng, lat]: [number, number]): { x: number; y: number; w: number; h: number } {
  const rad = (lat * Math.PI) / 180;
  const metres = ((2 * Math.PI * EARTH_RADIUS_M) / WORLD_PX) * Math.cos(rad);
  const px = ((lng + 180) / 360) * WORLD_PX;
  const py = (0.5 - Math.log(Math.tan(Math.PI / 4 + rad / 2)) / (2 * Math.PI)) * WORLD_PX;
  return { x: (AERIAL.x - px) * metres, y: (AERIAL.y - py) * metres, w: AERIAL.w * metres, h: AERIAL.h * metres };
}

/** Side of a square of water one foot deep holding this much, in metres. */
export const footDeepSquare = (m3: number): number => Math.sqrt(m3 / 0.3048);
