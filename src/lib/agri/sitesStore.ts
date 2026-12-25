/**
 * Saved lots, kept in this browser and nowhere else. Every write goes to
 * storage first: if the browser refuses, the page is told and nothing on
 * screen pretends to be saved.
 */

import { useSyncExternalStore } from "react";
import { readRecord, readSitesFile, sitesFile, type SiteRecord } from "./siteRecord";

const KEY = "mannahatta.sites";
const NAME_KEY = "mannahatta.name";

export interface SitesSnapshot {
  records: SiteRecord[];
  /** Why saved lots cannot be read or written, if they cannot. */
  problem: string | null;
}

const BLOCKED = "This browser won’t keep anything for this site, so lots can’t be saved here. A private window or a blocked-storage setting usually causes it.";

let snapshot: SitesSnapshot | null = null;
const listeners = new Set<() => void>();

function read(): SitesSnapshot {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return { records: [], problem: BLOCKED };
  }
  if (raw === null) return { records: [], problem: null };
  const file = readSitesFile(raw);
  // The stored text stays as it is, so a broken save can still be downloaded and looked at.
  return file.ok ? { records: file.records, problem: null } : { records: [], problem: `Your saved lots could not be read. ${file.problem}` };
}

const current = (): SitesSnapshot => (snapshot ??= read());

function changed() {
  snapshot = null;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  // Another tab may have saved a lot since this one last looked.
  const onStorage = (e: StorageEvent) => (e.key === KEY || e.key === null) && changed();
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Saves, or says why it could not. */
export function writeSites(records: SiteRecord[]): string | null {
  // Never over the top of a save that could not be read.
  const { problem } = (snapshot = read());
  if (problem) return problem;
  return writeCurrent(records);
}

/** Writes a list prepared from the just-read storage snapshot. */
function writeCurrent(records: SiteRecord[]): string | null {
  try {
    window.localStorage.setItem(KEY, sitesFile(records));
  } catch (e) {
    return e instanceof DOMException && e.name === "QuotaExceededError" ? "This browser has no room left for more lots. Download your lots, then remove some." : BLOCKED;
  }
  changed();
  return null;
}

/** Saves a new lot or one append to its current log. A stale tab must not
 * replace a newer chain or recreate a lot that was removed. This check is
 * not a cross-tab transaction: localStorage has no compare-and-swap.
 */
export function putSite(record: SiteRecord): string | null {
  const { records, problem } = read();
  if (problem) return problem;
  const incoming = readRecord(record);
  if (!incoming.ok) return incoming.problem;

  const existing = records.find((r) => r.id === record.id);
  if (!existing) {
    if (record.log.length !== 1) {
      changed();
      return "This lot was removed. Your entry was not saved.";
    }
    return writeCurrent([...records, record]);
  }

  const samePrefix = existing.log.every((entry, i) => record.log[i]?.hash === entry.hash);
  if (!samePrefix || record.log.length !== existing.log.length + 1) {
    changed();
    return "This lot changed in another tab. Your entry was not saved. Review the latest log before trying again.";
  }
  return writeCurrent(records.map((r) => (r.id === record.id ? record : r)));
}

export function removeSite(id: string): string | null {
  return writeSites((snapshot = read()).records.filter((r) => r.id !== id));
}

/** Clears a save that could not be read. Only on the visitor's say-so. */
export function forgetSites(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing was stored, so there is nothing to clear.
  }
  changed();
}

export const storedText = (): string => {
  try {
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};

export const useSites = (): SitesSnapshot => useSyncExternalStore(subscribe, current);

export function rememberedName(): string {
  try {
    return window.localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function rememberName(name: string): void {
  try {
    window.localStorage.setItem(NAME_KEY, name);
  } catch {
    // The name is only a convenience; the entry itself carries it.
  }
}
