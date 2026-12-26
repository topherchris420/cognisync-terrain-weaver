/**
 * Saved lots, kept in this browser and nowhere else. Every write goes to
 * storage first: if the browser refuses, the page is told and nothing on
 * screen pretends to be saved.
 */

import { useSyncExternalStore } from "react";
import { mergeSites, readRecord, readSitesFile, sitesFile, type Merge, type SiteRecord } from "./siteRecord";

const KEY = "mannahatta.sites";
const NAME_KEY = "mannahatta.name";
const LOCK = "mannahatta.sites.write";
const NO_LOCK = "This browser cannot coordinate safe changes to saved lots. Download a backup or open Sites in a supported browser. No change was made.";
const BUSY = "Another Sites operation is in progress. No change was made. Review the latest lots and try again.";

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
    if (listeners.size === 0) snapshot = null;
  };
}

/** All record mutations cooperate on one origin-scoped exclusive lock.
 * Refuse rather than guess at a non-atomic fallback. An already open older
 * app version or external storage editor does not participate in this lock.
 */
async function withSitesLock<T>(work: () => T, fail: (problem: string) => T): Promise<T> {
  try {
    if (!navigator.locks?.request) return fail(NO_LOCK);
    return await navigator.locks.request(LOCK, { mode: "exclusive", ifAvailable: true }, (lock) => {
      if (!lock) {
        changed();
        return fail(BUSY);
      }
      return work();
    });
  } catch {
    return fail(NO_LOCK);
  }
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
 * replace a newer chain or recreate a lot that was removed. Reads, validation
 * and writes are serialized with other cooperating tabs.
 */
export function putSite(record: SiteRecord): Promise<string | null> {
  return withSitesLock(() => {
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
  }, (problem) => problem);
}

/** Imports against the latest snapshot, never the rendered list from before
 * an asynchronous file read. Keep the existing merge/prefix rules intact.
 */
export function importSites(text: string): Promise<{ ok: true; merge: Merge } | { ok: false; problem: string }> {
  const incoming = readSitesFile(text);
  if (!incoming.ok) return Promise.resolve(incoming);
  return withSitesLock<{ ok: true; merge: Merge } | { ok: false; problem: string }>(() => {
    const { records, problem } = read();
    if (problem) return { ok: false, problem };
    const merge = mergeSites(records, incoming.records);
    if (!merge.added.length && !merge.updated.length) return { ok: true, merge };
    const failed = writeCurrent(merge.records);
    return failed ? { ok: false, problem: failed } : { ok: true, merge };
  }, (problem) => ({ ok: false, problem }));
}

/** Remove only the exact record the visitor confirmed, not a newer log. */
export function removeSite(expected: SiteRecord): Promise<string | null> {
  return withSitesLock(() => {
    const { records, problem } = read();
    if (problem) return problem;
    const existing = records.find((r) => r.id === expected.id);
    if (!existing || existing.log.length !== expected.log.length ||
        !existing.log.every((entry, i) => entry.hash === expected.log[i]?.hash)) {
      changed();
      return "This lot changed or was removed. Review the latest log before removing it.";
    }
    return writeCurrent(records.filter((r) => r.id !== expected.id));
  }, (problem) => problem);
}

/** Clears only the exact unreadable text explicitly shown to the visitor.
 * A concurrent restoration or newer corrupt record must not be deleted.
 */
export function forgetSites(expected: string): Promise<string | null> {
  return withSitesLock(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (!raw || raw !== expected || readSitesFile(raw).ok) {
        changed();
        return "Saved lots changed. Review or download what is now stored before deleting anything.";
      }
      window.localStorage.removeItem(KEY);
    } catch {
      return BLOCKED;
    }
    changed();
    return null;
  }, (problem) => problem);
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
