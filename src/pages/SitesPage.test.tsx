import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveToSites } from "@/components/sites/SaveToSites";
import { buildBrief, flushingSite, formatVolume, keptOut, REFERENCE_SCENARIO, type FieldScenario } from "@/lib/agri/parkingFieldBrief";
import { append, readRecord, readSitesFile, saveSite, siteId, sitesFile, type SiteRecord } from "@/lib/agri/siteRecord";
import { forgetSites, importSites, putSite, removeSite } from "@/lib/agri/sitesStore";
import SitesPage from "./SitesPage";

vi.mock("@/components/AppNav", () => ({ AppNav: () => null }));

const fixture = JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8"));
const queens = flushingSite(fixture);
const id = siteId(queens);
const wider: FieldScenario = { ...REFERENCE_SCENARIO, edgesPct: 9 };
const save = async (scenario = REFERENCE_SCENARIO) => {
  const saved = saveSite(queens, scenario, "Ana Ruiz", new Date());
  if (!saved.ok) throw new Error(saved.problem);
  expect(await putSite(saved.record)).toBeNull();
};
const stored = () => {
  const file = readSitesFile(localStorage.getItem("mannahatta.sites")!);
  if (!file.ok) throw new Error(file.problem);
  return file.records;
};
const state = () => {
  const read = readRecord(stored()[0]);
  if (!read.ok) throw new Error(read.problem);
  return read.state;
};
const open = (at: string) =>
  render(
    <MemoryRouter initialEntries={[at]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/sites" element={<SitesPage />} />
        <Route path="/sites/:id" element={<SitesPage />} />
      </Routes>
    </MemoryRouter>
  );
const control = (scenario: FieldScenario, blocked: string | null = null) =>
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <SaveToSites site={queens} scenario={scenario} blocked={blocked} />
    </MemoryRouter>
  );

// A deterministic synthetic LockManager: acquisitions are exclusive;
// ifAvailable refuses a contending writer without queueing it.
let held = new Set<string>();
const acquire = <T,>(name: string, options: LockOptions, callback: (lock: Lock | null) => T | Promise<T>): Promise<T> => {
  expect(options.mode).toBe("exclusive");
  expect(options.ifAvailable).toBe(true);
  if (held.has(name)) return Promise.resolve().then(() => callback(null));
  held.add(name);
  return Promise.resolve().then(() => callback({ name, mode: "exclusive" })).finally(() => { held.delete(name); });
};
let downloads: Blob[] = [];
beforeEach(() => {
  held = new Set();
  Object.defineProperty(navigator, "locks", { configurable: true, value: { request: acquire } });
  downloads = [];
  vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => fixture }));
  URL.createObjectURL = (b) => (downloads.push(b as Blob), "blob:x");
  URL.revokeObjectURL = () => undefined;
  HTMLAnchorElement.prototype.click = () => undefined;
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  Reflect.deleteProperty(navigator, "locks");
  vi.unstubAllGlobals();
});

const text = (blob: Blob) =>
  new Promise<string>((done) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.readAsText(blob);
  });

describe("the list of lots", () => {
  it("offers a way in when nothing is saved, and the Queens lot to try", async () => {
    open("/sites");
    expect(screen.getByRole("main")).toHaveTextContent("No lots saved yet");
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Start a brief" })).toHaveAttribute("href", "/brief");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Try it with the Queens lot" })); });
    expect(await screen.findByRole("table")).toHaveTextContent(queens.name);
  });

  it("shows the brief’s own figures, and none at all until your storm has a depth", async () => {
    await save();
    open("/sites");
    const result = buildBrief(queens, REFERENCE_SCENARIO);
    if (!result.ok) throw new Error();
    const garden = result.brief.options.find((o) => o.id === "edges")!;
    expect(screen.getByRole("table")).toHaveTextContent(`${formatVolume(result.brief, keptOut(result.brief, garden).central)} ft³`);
    await act(async () => { fireEvent.click(screen.getByRole("radio", { name: "Your own depth" })); });
    expect(screen.getByRole("table")).toHaveTextContent("No figures for this storm.");
    expect(screen.getByRole("table")).not.toHaveTextContent("$");
    fireEvent.change(screen.getByLabelText("Rain depth, inches"), { target: { value: "2.8" } });
    expect(screen.getByRole("table")).toHaveTextContent("$");
  });

  it("downloads a file that can be added back", async () => {
    await save();
    open("/sites");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Download these lots" })); });
    const file = await text(downloads[0]);
    expect(readSitesFile(file)).toEqual({ ok: true, records: stored() });
    await act(async () => { expect(await removeSite(stored()[0])).toBeNull(); });
    fireEvent.change(screen.getByLabelText("Sites file"), { target: { files: [{ text: async () => file }] } });
    expect(await screen.findByText(`Added ${queens.name}.`)).toBeInTheDocument();
    expect(stored()).toHaveLength(1);
  });

  it("preserves a lot saved while an imported file is still being read", async () => {
    open("/sites");
    // Two fictional lots derived from the bundled public fixture, not browser records.
    const first = saveSite({ ...queens, name: "Synthetic imported lot" }, REFERENCE_SCENARIO, "Synthetic A", new Date());
    const second = saveSite({ ...queens, name: "Synthetic concurrent lot", ring: queens.ring.map(([lng, lat]) => [lng + 0.001, lat]) }, REFERENCE_SCENARIO, "Synthetic B", new Date());
    if (!first.ok || !second.ok) throw new Error("bad fixture");
    let release!: (value: string) => void;
    const delayed = new Promise<string>((resolve) => { release = resolve; });
    fireEvent.change(screen.getByLabelText("Sites file"), { target: { files: [{ text: () => delayed }] } });
    await act(async () => { expect(await putSite(second.record)).toBeNull(); });
    release(sitesFile([first.record]));
    expect(await screen.findByText("Added Synthetic imported lot.")).toBeInTheDocument();
    expect(stored().map((r) => r.id).sort()).toEqual([first.record.id, second.record.id].sort());
  });

  it("leaves a save it cannot read alone, and hands it back", async () => {
    localStorage.setItem("mannahatta.sites", "{half a file");
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    forgetSnapshot();
    open("/sites");
    expect(screen.getByRole("alert")).toHaveTextContent(/could not be read/);
    await act(async () => { expect(await importSites(sitesFile([]))).toMatchObject({ ok: false, problem: expect.stringMatching(/could not be read/) }); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Download what is stored" })); });
    expect(await text(downloads[0])).toBe("{half a file");
    expect(localStorage.getItem("mannahatta.sites")).toBe("{half a file");
  });
});

/** Another tab changing storage makes this one look again. */
function forgetSnapshot() {
  const { unmount } = open("/sites");
  act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "mannahatta.sites" })); });
  unmount();
}

describe("one lot", () => {
  it("records a check only with a name on it, and a problem only with words", async () => {
    await save();
    open(`/sites/${id}`);
    const drains = within(document.getElementById("check-drains")!);
    await act(async () => { fireEvent.click(drains.getByRole("radio", { name: "Problem" })); });
    await act(async () => { fireEvent.click(drains.getByRole("button", { name: "Record" })); });
    expect(drains.getByRole("alert")).toHaveTextContent("Add your name above first.");
    fireEvent.change(screen.getByLabelText("Your name, for the log"), { target: { value: "Ana Ruiz" } });
    await act(async () => { fireEvent.click(drains.getByRole("button", { name: "Record" })); });
    expect(drains.getByRole("alert")).toHaveTextContent("Say what the problem is.");
    fireEvent.change(drains.getByLabelText("What’s the problem?"), { target: { value: "Blocked inlet" } });
    await act(async () => { fireEvent.click(drains.getByRole("button", { name: "Record" })); });
    expect(state().checks.drains).toMatchObject({ finding: "issue", note: "Blocked inlet", by: "Ana Ruiz" });
    expect(document.getElementById("check-drains")).toHaveFocus();
  });

  it("changes the scenario only once two people have signed", async () => {
    await save();
    localStorage.setItem("mannahatta.name", "Ana Ruiz");
    open(`/sites/${id}?storm=inch&garden=9&paving=30`);
    fireEvent.change(screen.getByLabelText("Why change it?"), { target: { value: "Room on the south edge" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Propose the change" })); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Sign as preparer" })); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Sign as reviewer" })); });
    expect(screen.getByRole("alert")).toHaveTextContent("The reviewer has to be somebody else, unless you work alone.");
    expect(state().scenario.edgesPct).toBe(6);
    fireEvent.change(screen.getByLabelText("Your name, for the log"), { target: { value: "Ben Cole" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Sign as reviewer" })); });
    expect(state().scenario.edgesPct).toBe(9);
    expect(screen.getByRole("heading", { name: "The agreed scenario" })).toHaveFocus();
  });

  it("is removed only after a second yes", async () => {
    await save();
    open(`/sites/${id}`);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Remove this lot" })); });
    expect(stored()).toHaveLength(1);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Remove it" })); });
    expect(stored()).toHaveLength(0);
    expect(screen.getByRole("main")).toHaveTextContent("No lots saved yet");
  });

  it("does not delete a newer log after the visitor opens the confirmation", async () => {
    await save();
    const base = stored()[0];
    open(`/sites/${id}`);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Remove this lot" })); });
    const other = append(base, { kind: "checked", check: "stalls", finding: "ok", note: "Synthetic concurrent note", by: "Synthetic B" }, new Date());
    if (!other.ok) throw new Error(other.problem);
    await act(async () => { expect(await putSite(other.record)).toBeNull(); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Remove it" })); });
    expect(screen.getByRole("alert")).toHaveTextContent(/changed/);
    expect(stored()[0]).toEqual(other.record);
  });

  it("says where to find a lot that was saved on another device", async () => {
    open("/sites/nothing");
    expect(screen.getByRole("main")).toHaveTextContent("That lot isn’t saved here");
  });
});

describe("stale visit records", () => {
  const withCheck = (record: SiteRecord, check: "stalls" | "drains", note: string) => {
    const added = append(record, { kind: "checked", check, finding: "ok", note, by: "Ben Cole" }, new Date());
    if (!added.ok) throw new Error(added.problem);
    return added.record;
  };

  it("refuses a divergent continuation and keeps the exact newer stored bytes", async () => {
    await save();
    const base = stored()[0];
    expect(await putSite(withCheck(base, "stalls", "Count confirmed"))).toBeNull();
    const newer = localStorage.getItem("mannahatta.sites");
    expect(await putSite(withCheck(base, "drains", "Inlet confirmed"))).toMatch(/changed|newer/i);
    expect(localStorage.getItem("mannahatta.sites")).toBe(newer);
    expect(state().checks.stalls.note).toBe("Count confirmed");
    expect(state().checks.drains.finding).toBe("open");
  });

  it("never replaces a visited lot with a stale initial save", async () => {
    await save();
    const base = stored()[0];
    expect(await putSite(withCheck(base, "stalls", "Count confirmed"))).toBeNull();
    const newer = localStorage.getItem("mannahatta.sites");
    expect(await putSite(base)).toMatch(/changed|newer/i);
    expect(localStorage.getItem("mannahatta.sites")).toBe(newer);
  });

  it("does not resurrect a deleted lot from a stale visit form", async () => {
    await save();
    const base = stored()[0];
    expect(await removeSite(base)).toBeNull();
    const empty = localStorage.getItem("mannahatta.sites");
    expect(await putSite(withCheck(base, "drains", "Inlet confirmed"))).toMatch(/removed|no longer/i);
    expect(localStorage.getItem("mannahatta.sites")).toBe(empty);
    expect(stored()).toHaveLength(0);
  });

  it("allows a fresh continuation after the conflict, keeping both checks and their log", async () => {
    await save();
    const base = stored()[0];
    expect(await putSite(withCheck(base, "stalls", "Count confirmed"))).toBeNull();
    const fresh = stored()[0];
    expect(await putSite(withCheck(fresh, "drains", "Inlet confirmed"))).toBeNull();
    expect(stored()[0].log).toHaveLength(3);
    expect(state().checks.stalls.note).toBe("Count confirmed");
    expect(state().checks.drains.note).toBe("Inlet confirmed");
  });

  it("preserves a different saved lot and refuses unreadable storage", async () => {
    await save();
    const base = stored()[0];
    const other = saveSite({ ...queens, ring: queens.ring.map(([lng, lat]) => [lng + 0.001, lat]), name: "Synthetic second lot" }, REFERENCE_SCENARIO, "Ben Cole", new Date());
    if (!other.ok) throw new Error(other.problem);
    expect(await putSite(other.record)).toBeNull();
    expect(await putSite(withCheck(base, "stalls", "Count confirmed"))).toBeNull();
    expect(stored()).toHaveLength(2);
    expect(stored()[1]).toEqual(other.record);
    localStorage.setItem("mannahatta.sites", "{incomplete");
    expect(await putSite(withCheck(base, "drains", "Inlet confirmed"))).toMatch(/could not be read/i);
    expect(localStorage.getItem("mannahatta.sites")).toBe("{incomplete");
  });

  it("keeps a draft visible even when another tab records the same check", async () => {
    await save();
    const base = stored()[0];
    localStorage.setItem("mannahatta.name", "Ana Ruiz");
    open(`/sites/${id}`);
    const drains = within(document.getElementById("check-drains")!);
    await act(async () => { fireEvent.click(drains.getByRole("radio", { name: "Problem" })); });
    fireEvent.change(drains.getByLabelText("What’s the problem?"), { target: { value: "Blocked inlet" } });
    const newer = sitesFile([withCheck(base, "drains", "Inlet confirmed")]);
    localStorage.setItem("mannahatta.sites", newer);
    await act(async () => { fireEvent.click(drains.getByRole("button", { name: "Record" })); });
    expect(drains.getByRole("alert")).toHaveTextContent(/changed|newer/i);
    expect(drains.getByLabelText("What’s the problem?")).toHaveValue("Blocked inlet");
    expect(drains.getByText(/Currently recorded: Fine.*Inlet confirmed/)).toBeInTheDocument();
    expect(localStorage.getItem("mannahatta.sites")).toBe(newer);
    await act(async () => { fireEvent.click(drains.getByRole("button", { name: "Record" })); });
    expect(stored()[0].log).toHaveLength(3);
    expect(state().checks.drains.note).toBe("Blocked inlet");
  });

  it("shows the conflict in the visit form, retains the typed note and permits a retry", async () => {
    await save();
    const base = stored()[0];
    localStorage.setItem("mannahatta.name", "Ana Ruiz");
    open(`/sites/${id}`);
    const drains = within(document.getElementById("check-drains")!);
    await act(async () => { fireEvent.click(drains.getByRole("radio", { name: "Problem" })); });
    fireEvent.change(drains.getByLabelText("What’s the problem?"), { target: { value: "Blocked inlet" } });
    // Another tab wrote the record; intentionally don't dispatch its storage
    // event yet. The current view still has the original record.
    const newer = sitesFile([withCheck(base, "stalls", "Count confirmed")]);
    localStorage.setItem("mannahatta.sites", newer);
    await act(async () => { fireEvent.click(drains.getByRole("button", { name: "Record" })); });
    expect(drains.getByRole("alert")).toHaveTextContent(/changed|newer/i);
    expect(drains.getByLabelText("What’s the problem?")).toHaveValue("Blocked inlet");
    expect(localStorage.getItem("mannahatta.sites")).toBe(newer);
    await act(async () => { fireEvent.click(drains.getByRole("button", { name: "Record" })); });
    expect(stored()[0].log).toHaveLength(3);
    expect(state().checks.stalls.note).toBe("Count confirmed");
    expect(state().checks.drains.note).toBe("Blocked inlet");
  });
});

describe("synthetic concurrent storage mutations", () => {
  const checked = (record: SiteRecord) => {
    const added = append(record, { kind: "checked", check: "stalls", finding: "ok", note: "Synthetic check", by: "Synthetic A" }, new Date());
    if (!added.ok) throw new Error(added.problem);
    return added.record;
  };
  it("refuses competing writes under the same exclusive lock and permits a fresh retry", async () => {
    await save();
    const base = stored()[0];
    const second = saveSite({ ...queens, name: "Synthetic second", ring: queens.ring.map(([lng, lat]) => [lng + 0.001, lat]) }, REFERENCE_SCENARIO, "Synthetic B", new Date());
    if (!second.ok) throw new Error(second.problem);
    const [first, conflict] = await Promise.all([putSite(checked(base)), putSite(second.record)]);
    expect(first).toBeNull();
    expect(conflict).toMatch(/in progress/);
    expect(stored()[0].log).toHaveLength(2);
    expect(await putSite(second.record)).toBeNull();
    expect(stored()).toHaveLength(2);
  });

  it("does not remove a log extended after the deletion was confirmed", async () => {
    await save();
    const base = stored()[0];
    expect(await putSite(checked(base))).toBeNull();
    const bytes = localStorage.getItem("mannahatta.sites");
    expect(await removeSite(base)).toMatch(/changed/);
    expect(localStorage.getItem("mannahatta.sites")).toBe(bytes);
    expect(await removeSite(stored()[0])).toBeNull();
    expect(stored()).toHaveLength(0);
  });

  it("refuses a deletion if the unreadable bytes were restored or replaced", async () => {
    const raw = "{synthetic-broken";
    localStorage.setItem("mannahatta.sites", raw);
    localStorage.setItem("mannahatta.sites", "{newer-broken");
    expect(await forgetSites(raw)).toMatch(/changed/);
    expect(localStorage.getItem("mannahatta.sites")).toBe("{newer-broken");
    const restored = saveSite(queens, REFERENCE_SCENARIO, "Synthetic A", new Date());
    if (!restored.ok) throw new Error(restored.problem);
    const bytes = sitesFile([restored.record]);
    localStorage.setItem("mannahatta.sites", bytes);
    expect(await forgetSites(raw)).toMatch(/changed/);
    expect(localStorage.getItem("mannahatta.sites")).toBe(bytes);
    localStorage.setItem("mannahatta.sites", raw);
    expect(await forgetSites(raw)).toBeNull();
    expect(localStorage.getItem("mannahatta.sites")).toBeNull();
  });

  it.each(["missing", "rejected"] as const)("preserves readable and unreadable backups when locks are %s", async (mode) => {
    await save();
    const base = stored()[0];
    const bytes = localStorage.getItem("mannahatta.sites");
    Object.defineProperty(navigator, "locks", { configurable: true, value: mode === "missing" ? undefined : { request: () => Promise.reject(new Error("denied")) } });
    expect(await putSite(checked(base))).toMatch(/safe changes/);
    expect(await importSites(sitesFile([checked(base)]))).toMatchObject({ ok: false, problem: expect.stringMatching(/safe changes/) });
    expect(await removeSite(base)).toMatch(/safe changes/);
    expect(localStorage.getItem("mannahatta.sites")).toBe(bytes);
    const raw = "{synthetic-broken";
    localStorage.setItem("mannahatta.sites", raw);
    expect(await forgetSites(raw)).toMatch(/safe changes/);
    expect(localStorage.getItem("mannahatta.sites")).toBe(raw);
  });

  it("keeps exact bytes on quota failure and permits an ordinary retry", async () => {
    await save();
    const base = stored()[0];
    const bytes = localStorage.getItem("mannahatta.sites");
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("synthetic quota", "QuotaExceededError");
    });
    try {
      expect(await putSite(checked(base))).toMatch(/no room left/);
      expect(localStorage.getItem("mannahatta.sites")).toBe(bytes);
    } finally { write.mockRestore(); }
    expect(await putSite(checked(base))).toBeNull();
    expect(stored()[0].log).toHaveLength(2);
  });

  it("leaves a readable backup downloadable without Web Locks", async () => {
    await save();
    const bytes = localStorage.getItem("mannahatta.sites");
    Object.defineProperty(navigator, "locks", { configurable: true, value: undefined });
    open("/sites");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Download these lots" })); });
    expect(readSitesFile(await text(downloads[0]))).toEqual({ ok: true, records: stored() });
    expect(localStorage.getItem("mannahatta.sites")).toBe(bytes);
  });

  it("does not rewrite identical or diverging imported logs", async () => {
    await save();
    const base = stored()[0];
    const candidate = checked(base);
    expect(await putSite(candidate)).toBeNull();
    const bytes = localStorage.getItem("mannahatta.sites");
    // An older file is already contained in the saved chain.
    const result = await importSites(sitesFile([base]));
    expect(result).toMatchObject({ ok: true, merge: { added: [], updated: [] } });
    expect(localStorage.getItem("mannahatta.sites")).toBe(bytes);
    const conflicting = append(base, { kind: "checked", check: "drains", finding: "ok", note: "Synthetic divergent", by: "Synthetic B" }, new Date());
    if (!conflicting.ok) throw new Error(conflicting.problem);
    expect(await importSites(sitesFile([conflicting.record]))).toMatchObject({ ok: true, merge: { apart: [queens.name] } });
    expect(localStorage.getItem("mannahatta.sites")).toBe(bytes);
  });

  it("holds the same lock for every mutation including import, remove and recovery", async () => {
    await save();
    const base = stored()[0];
    const bytes = localStorage.getItem("mannahatta.sites");
    held.add("mannahatta.sites.write");
    expect(await putSite(checked(base))).toMatch(/in progress/);
    expect(await importSites(sitesFile([checked(base)]))).toMatchObject({ ok: false, problem: expect.stringMatching(/in progress/) });
    expect(await removeSite(base)).toMatch(/in progress/);
    expect(localStorage.getItem("mannahatta.sites")).toBe(bytes);
    const raw = "{synthetic-broken";
    localStorage.setItem("mannahatta.sites", raw);
    expect(await forgetSites(raw)).toMatch(/in progress/);
    expect(localStorage.getItem("mannahatta.sites")).toBe(raw);
  });
});

describe("saving from a brief", () => {
  it("asks for a name once, then links to the lot", async () => {
    control(REFERENCE_SCENARIO);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save to Sites" })); });
    expect(localStorage.getItem("mannahatta.sites")).toBeNull();
    fireEvent.change(screen.getByLabelText("Your name, for the log"), { target: { value: "Ana Ruiz" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save to Sites" })); });
    await waitFor(() => expect(screen.getByRole("link", { name: "Open it in Sites" })).toHaveAttribute("href", `/sites/${id}`));
    expect(stored()[0].log[0].event.by).toBe("Ana Ruiz");
  });

  it("waits while there is nothing sound to save", async () => {
    control(REFERENCE_SCENARIO, "Still reading the soil map and lidar.");
    expect(screen.getByRole("button", { name: "Save to Sites" })).toBeDisabled();
  });

  it("carries a different scenario over as a proposal, never as a silent overwrite", async () => {
    await save();
    const before = sitesFile(stored());
    control(wider);
    expect(screen.getByRole("link", { name: "Propose this change" })).toHaveAttribute("href", `/sites/${id}?storm=inch&garden=9&paving=30`);
    expect(sitesFile(stored())).toBe(before);
  });
});
