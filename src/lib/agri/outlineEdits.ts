import { sidesCross, snapCorner, type LngLat } from "./siteBrief";

/** An outline while it is being drawn, with what Undo needs to take back the last change. */
export interface Outline {
  corners: LngLat[];
  /** The corners before each change, oldest first. */
  past: LngLat[][];
  /** Edits with the same name are one change: every step of a drag, or a held arrow key. */
  run: string | null;
  /** The corner that was tapped, for removing it. */
  selected: number | null;
}

export const startOutline = (corners: LngLat[]): Outline => ({ corners, past: [], run: null, selected: null });

export function editOutline(o: Outline, next: LngLat[], run?: string): Outline {
  const same = run !== undefined && run === o.run;
  return {
    corners: next.map(snapCorner),
    past: same ? o.past : [...o.past, o.corners],
    run: run ?? null,
    // Adding or removing a corner renumbers the rest.
    selected: next.length === o.corners.length ? o.selected : null,
  };
}

export function undoOutline(o: Outline): Outline {
  if (!o.past.length) return o;
  return { corners: o.past[o.past.length - 1], past: o.past.slice(0, -1), run: null, selected: null };
}

/** How near a side a tap has to be to add a corner to it, in screen pixels. */
const ON_SIDE_PX = 12;
/** Wider when the tap would otherwise make sides cross, which nobody means to draw. */
const RESCUE_PX = 24;

/**
 * A tap on a side adds a corner between that side's two. Any other tap adds
 * the next corner. Beside an existing corner is not on a side, so a small jog
 * can still be drawn.
 */
export function addCorner(corners: LngLat[], at: LngLat, project: (c: LngLat) => { x: number; y: number }): LngLat[] {
  const next = [...corners, at];
  if (corners.length < 3) return next;
  const p = corners.map(project);
  const tap = project(at);
  let nearest = { after: -1, px: sidesCross(next) ? RESCUE_PX : ON_SIDE_PX };
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const length = Math.hypot(dx, dy);
    if (!length) return;
    const along = ((tap.x - a.x) * dx + (tap.y - a.y) * dy) / length;
    if (along < ON_SIDE_PX || along > length - ON_SIDE_PX) return;
    const px = Math.abs((tap.x - a.x) * dy - (tap.y - a.y) * dx) / length;
    if (px <= nearest.px) nearest = { after: i, px };
  });
  return nearest.after < 0 ? next : [...corners.slice(0, nearest.after + 1), at, ...corners.slice(nearest.after + 1)];
}
