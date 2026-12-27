import { MAX_CORNERS, type LngLat } from "./siteBrief";

/**
 * An outline nobody has finished yet, kept so a reload or a look at another
 * page does not cost the corners. It is held in sessionStorage, not
 * localStorage: a lot may belong to a client, and this goes when the tab does.
 */
export interface OutlineDraft {
  /** Where it was started: "" for a plain start, "find:<address>", "madison" or "edit:<outline>". */
  from: string;
  corners: LngLat[];
  name: string;
  /** The preparer typed the name, so a later address must not replace it. */
  named: boolean;
  spaces: string;
}

const KEY = "mannahatta-outline-draft";

const isCorner = (c: unknown): c is LngLat => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90;

export function saveDraft(draft: OutlineDraft): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Blocked or full storage: outlining works, it just cannot be picked up again.
  }
}

export function clearDraft(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}

/** The draft for this start. A plain start picks up any unfinished lot, but not edits to a brief that already exists. */
export function readDraft(from: string): OutlineDraft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<OutlineDraft> | null;
    if (!d || typeof d.from !== "string" || typeof d.name !== "string" || typeof d.spaces !== "string") return null;
    if (!Array.isArray(d.corners) || !d.corners.length || d.corners.length > MAX_CORNERS || !d.corners.every(isCorner)) return null;
    if (d.from !== from && (from !== "" || d.from.startsWith("edit:"))) return null;
    return { from: d.from, corners: d.corners, name: d.name, named: d.named === true, spaces: d.spaces };
  } catch {
    return null;
  }
}
