import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveToSites } from "@/components/sites/SaveToSites";
import { buildBrief, flushingSite, formatVolume, keptOut, REFERENCE_SCENARIO, type FieldScenario } from "@/lib/agri/parkingFieldBrief";
import { append, readRecord, readSitesFile, saveSite, siteId, sitesFile, type SiteRecord } from "@/lib/agri/siteRecord";
import { forgetSites, putSite, removeSite, writeSites } from "@/lib/agri/sitesStore";
import SitesPage from "./SitesPage";

vi.mock("@/components/AppNav", () => ({ AppNav: () => null }));

const fixture = JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8"));
const queens = flushingSite(fixture);
const id = siteId(queens);
const wider: FieldScenario = { ...REFERENCE_SCENARIO, edgesPct: 9 };
const save = (scenario = REFERENCE_SCENARIO) => {
  const saved = saveSite(queens, scenario, "Ana Ruiz", new Date());
  if (!saved.ok) throw new Error(saved.problem);
  expect(putSite(saved.record)).toBeNull();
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

let downloads: Blob[] = [];
beforeEach(() => {
  downloads = [];
  vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => fixture }));
  URL.createObjectURL = (b) => (downloads.push(b as Blob), "blob:x");
  URL.revokeObjectURL = () => undefined;
  HTMLAnchorElement.prototype.click = () => undefined;
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  forgetSites();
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
    fireEvent.click(screen.getByRole("button", { name: "Try it with the Queens lot" }));
    expect(await screen.findByRole("table")).toHaveTextContent(queens.name);
  });

  it("shows the brief’s own figures, and none at all until your storm has a depth", () => {
    save();
    open("/sites");
    const result = buildBrief(queens, REFERENCE_SCENARIO);
    if (!result.ok) throw new Error();
    const garden = result.brief.options.find((o) => o.id === "edges")!;
    expect(screen.getByRole("table")).toHaveTextContent(`${formatVolume(result.brief, keptOut(result.brief, garden).central)} ft³`);
    fireEvent.click(screen.getByRole("radio", { name: "Your own depth" }));
    expect(screen.getByRole("table")).toHaveTextContent("No figures for this storm.");
    expect(screen.getByRole("table")).not.toHaveTextContent("$");
    fireEvent.change(screen.getByLabelText("Rain depth, inches"), { target: { value: "2.8" } });
    expect(screen.getByRole("table")).toHaveTextContent("$");
  });

  it("downloads a file that can be added back", async () => {
    save();
    open("/sites");
    fireEvent.click(screen.getByRole("button", { name: "Download these lots" }));
    const file = await text(downloads[0]);
    expect(readSitesFile(file)).toEqual({ ok: true, records: stored() });
    act(() => void writeSites([]));
    fireEvent.change(screen.getByLabelText("Sites file"), { target: { files: [{ text: async () => file }] } });
    expect(await screen.findByText(`Added ${queens.name}.`)).toBeInTheDocument();
    expect(stored()).toHaveLength(1);
  });

  it("leaves a save it cannot read alone, and hands it back", async () => {
    localStorage.setItem("mannahatta.sites", "{half a file");
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    forgetSnapshot();
    open("/sites");
    expect(screen.getByRole("alert")).toHaveTextContent(/could not be read/);
    expect(writeSites([])).toMatch(/could not be read/);
    fireEvent.click(screen.getByRole("button", { name: "Download what is stored" }));
    expect(await text(downloads[0])).toBe("{half a file");
    expect(localStorage.getItem("mannahatta.sites")).toBe("{half a file");
  });
});

/** Another tab changing storage makes this one look again. */
function forgetSnapshot() {
  const { unmount } = open("/sites");
  window.dispatchEvent(new StorageEvent("storage", { key: "mannahatta.sites" }));
  unmount();
}

describe("one lot", () => {
  it("records a check only with a name on it, and a problem only with words", () => {
    save();
    open(`/sites/${id}`);
    const drains = within(document.getElementById("check-drains")!);
    fireEvent.click(drains.getByRole("radio", { name: "Problem" }));
    fireEvent.click(drains.getByRole("button", { name: "Record" }));
    expect(drains.getByRole("alert")).toHaveTextContent("Add your name above first.");
    fireEvent.change(screen.getByLabelText("Your name, for the log"), { target: { value: "Ana Ruiz" } });
    fireEvent.click(drains.getByRole("button", { name: "Record" }));
    expect(drains.getByRole("alert")).toHaveTextContent("Say what the problem is.");
    fireEvent.change(drains.getByLabelText("What’s the problem?"), { target: { value: "Blocked inlet" } });
    fireEvent.click(drains.getByRole("button", { name: "Record" }));
    expect(state().checks.drains).toMatchObject({ finding: "issue", note: "Blocked inlet", by: "Ana Ruiz" });
    expect(document.getElementById("check-drains")).toHaveFocus();
  });

  it("changes the scenario only once two people have signed", () => {
    save();
    localStorage.setItem("mannahatta.name", "Ana Ruiz");
    open(`/sites/${id}?storm=inch&garden=9&paving=30`);
    fireEvent.change(screen.getByLabelText("Why change it?"), { target: { value: "Room on the south edge" } });
    fireEvent.click(screen.getByRole("button", { name: "Propose the change" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign as preparer" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign as reviewer" }));
    expect(screen.getByRole("alert")).toHaveTextContent("The reviewer has to be somebody else, unless you work alone.");
    expect(state().scenario.edgesPct).toBe(6);
    fireEvent.change(screen.getByLabelText("Your name, for the log"), { target: { value: "Ben Cole" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign as reviewer" }));
    expect(state().scenario.edgesPct).toBe(9);
    expect(screen.getByRole("heading", { name: "The agreed scenario" })).toHaveFocus();
  });

  it("is removed only after a second yes", () => {
    save();
    open(`/sites/${id}`);
    fireEvent.click(screen.getByRole("button", { name: "Remove this lot" }));
    expect(stored()).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Remove it" }));
    expect(stored()).toHaveLength(0);
    expect(screen.getByRole("main")).toHaveTextContent("No lots saved yet");
  });

  it("says where to find a lot that was saved on another device", () => {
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

  it("refuses a divergent continuation and keeps the exact newer stored bytes", () => {
    save();
    const base = stored()[0];
    expect(putSite(withCheck(base, "stalls", "Count confirmed"))).toBeNull();
    const newer = localStorage.getItem("mannahatta.sites");
    expect(putSite(withCheck(base, "drains", "Inlet confirmed"))).toMatch(/changed|newer/i);
    expect(localStorage.getItem("mannahatta.sites")).toBe(newer);
    expect(state().checks.stalls.note).toBe("Count confirmed");
    expect(state().checks.drains.finding).toBe("open");
  });

  it("never replaces a visited lot with a stale initial save", () => {
    save();
    const base = stored()[0];
    expect(putSite(withCheck(base, "stalls", "Count confirmed"))).toBeNull();
    const newer = localStorage.getItem("mannahatta.sites");
    expect(putSite(base)).toMatch(/changed|newer/i);
    expect(localStorage.getItem("mannahatta.sites")).toBe(newer);
  });

  it("does not resurrect a deleted lot from a stale visit form", () => {
    save();
    const base = stored()[0];
    expect(removeSite(id)).toBeNull();
    const empty = localStorage.getItem("mannahatta.sites");
    expect(putSite(withCheck(base, "drains", "Inlet confirmed"))).toMatch(/removed|no longer/i);
    expect(localStorage.getItem("mannahatta.sites")).toBe(empty);
    expect(stored()).toHaveLength(0);
  });

  it("allows a fresh continuation after the conflict, keeping both checks and their log", () => {
    save();
    const base = stored()[0];
    expect(putSite(withCheck(base, "stalls", "Count confirmed"))).toBeNull();
    const fresh = stored()[0];
    expect(putSite(withCheck(fresh, "drains", "Inlet confirmed"))).toBeNull();
    expect(stored()[0].log).toHaveLength(3);
    expect(state().checks.stalls.note).toBe("Count confirmed");
    expect(state().checks.drains.note).toBe("Inlet confirmed");
  });

  it("preserves a different saved lot and refuses unreadable storage", () => {
    save();
    const base = stored()[0];
    const other = saveSite({ ...queens, ring: queens.ring.map(([lng, lat]) => [lng + 0.001, lat]), name: "Synthetic second lot" }, REFERENCE_SCENARIO, "Ben Cole", new Date());
    if (!other.ok) throw new Error(other.problem);
    expect(putSite(other.record)).toBeNull();
    expect(putSite(withCheck(base, "stalls", "Count confirmed"))).toBeNull();
    expect(stored()).toHaveLength(2);
    expect(stored()[1]).toEqual(other.record);
    localStorage.setItem("mannahatta.sites", "{incomplete");
    expect(putSite(withCheck(base, "drains", "Inlet confirmed"))).toMatch(/could not be read/i);
    expect(localStorage.getItem("mannahatta.sites")).toBe("{incomplete");
  });

  it("keeps a draft visible even when another tab records the same check", () => {
    save();
    const base = stored()[0];
    localStorage.setItem("mannahatta.name", "Ana Ruiz");
    open(`/sites/${id}`);
    const drains = within(document.getElementById("check-drains")!);
    fireEvent.click(drains.getByRole("radio", { name: "Problem" }));
    fireEvent.change(drains.getByLabelText("What’s the problem?"), { target: { value: "Blocked inlet" } });
    const newer = sitesFile([withCheck(base, "drains", "Inlet confirmed")]);
    localStorage.setItem("mannahatta.sites", newer);
    fireEvent.click(drains.getByRole("button", { name: "Record" }));
    expect(drains.getByRole("alert")).toHaveTextContent(/changed|newer/i);
    expect(drains.getByLabelText("What’s the problem?")).toHaveValue("Blocked inlet");
    expect(drains.getByText(/Currently recorded: Fine.*Inlet confirmed/)).toBeInTheDocument();
    expect(localStorage.getItem("mannahatta.sites")).toBe(newer);
    fireEvent.click(drains.getByRole("button", { name: "Record" }));
    expect(stored()[0].log).toHaveLength(3);
    expect(state().checks.drains.note).toBe("Blocked inlet");
  });

  it("shows the conflict in the visit form, retains the typed note and permits a retry", () => {
    save();
    const base = stored()[0];
    localStorage.setItem("mannahatta.name", "Ana Ruiz");
    open(`/sites/${id}`);
    const drains = within(document.getElementById("check-drains")!);
    fireEvent.click(drains.getByRole("radio", { name: "Problem" }));
    fireEvent.change(drains.getByLabelText("What’s the problem?"), { target: { value: "Blocked inlet" } });
    // Another tab wrote the record; intentionally don't dispatch its storage
    // event yet. The current view still has the original record.
    const newer = sitesFile([withCheck(base, "stalls", "Count confirmed")]);
    localStorage.setItem("mannahatta.sites", newer);
    fireEvent.click(drains.getByRole("button", { name: "Record" }));
    expect(drains.getByRole("alert")).toHaveTextContent(/changed|newer/i);
    expect(drains.getByLabelText("What’s the problem?")).toHaveValue("Blocked inlet");
    expect(localStorage.getItem("mannahatta.sites")).toBe(newer);
    fireEvent.click(drains.getByRole("button", { name: "Record" }));
    expect(stored()[0].log).toHaveLength(3);
    expect(state().checks.stalls.note).toBe("Count confirmed");
    expect(state().checks.drains.note).toBe("Blocked inlet");
  });
});

describe("saving from a brief", () => {
  it("asks for a name once, then links to the lot", async () => {
    control(REFERENCE_SCENARIO);
    fireEvent.click(screen.getByRole("button", { name: "Save to Sites" }));
    expect(localStorage.getItem("mannahatta.sites")).toBeNull();
    fireEvent.change(screen.getByLabelText("Your name, for the log"), { target: { value: "Ana Ruiz" } });
    fireEvent.click(screen.getByRole("button", { name: "Save to Sites" }));
    await waitFor(() => expect(screen.getByRole("link", { name: "Open it in Sites" })).toHaveAttribute("href", `/sites/${id}`));
    expect(stored()[0].log[0].event.by).toBe("Ana Ruiz");
  });

  it("waits while there is nothing sound to save", () => {
    control(REFERENCE_SCENARIO, "Still reading the soil map and lidar.");
    expect(screen.getByRole("button", { name: "Save to Sites" })).toBeDisabled();
  });

  it("carries a different scenario over as a proposal, never as a silent overwrite", () => {
    save();
    const before = sitesFile(stored());
    control(wider);
    expect(screen.getByRole("link", { name: "Propose this change" })).toHaveAttribute("href", `/sites/${id}?storm=inch&garden=9&paving=30`);
    expect(sitesFile(stored())).toBe(before);
  });
});
