import { readFileSync } from "node:fs";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REVIEW_KEY } from "@/lib/futures/review";
import FuturesPage from "./FuturesPage";

vi.mock("@/components/AppNav", () => ({ AppNav: () => null }));

const file = (name: string) => JSON.parse(readFileSync(`public/data/futures/${name}.json`, "utf8"));
const records: Record<string, unknown> = { baseline: file("baseline"), scene: file("scene"), patterns: file("patterns") };
let broken = new Set<string>();
let address = "";

function Address() {
  address = useLocation().search;
  return null;
}

const open = (at = "/futures") =>
  render(
    <MemoryRouter initialEntries={[at]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Address />
      <Routes><Route path="/futures" element={<FuturesPage />} /></Routes>
    </MemoryRouter>,
  );

const ready = () => screen.findByRole("heading", { name: "Weigh the explanations yourself" });
const future = (name: string) => screen.getByRole("radio", { name });
const table = (name: string) => screen.getAllByRole("table").find((t) => t.querySelector(".fl-indicator-name")?.textContent === name)!;
const row = (indicator: string, lane: string) => within(within(table(indicator)).getByRole("rowheader", { name: lane }).closest("tr")!).getAllByRole("cell").at(-1)!.textContent;
const firstReading = () => screen.getAllByRole("combobox", { name: /How does this finding bear/ })[0] as HTMLSelectElement;

beforeEach(() => {
  broken = new Set();
  localStorage.clear();
  vi.stubGlobal("fetch", async (url: string) => {
    const name = /futures\/(\w+)\.json/.exec(url)![1];
    return broken.has(name) ? { ok: false, status: 500 } : { ok: true, json: async () => records[name] };
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.location.hash = "";
});

describe("the futures lab", () => {
  it("opens on today and says what it is not", async () => {
    open();
    await ready();
    expect(future("Today")).toBeChecked();
    expect(screen.getByText(/None of this is a forecast, a plan or advice/)).toBeInTheDocument();
    expect(screen.getByText(/There is no total and no winner/)).toBeInTheDocument();
  });

  it("plays the film on request and returns to the same comparison", async () => {
    open("/futures?future=sponge&rain=1");
    await ready();
    const before = address;
    const trigger = screen.getByRole("button", { name: /Watch Resonance/ });
    const player = screen.getByLabelText("Resonance", { selector: "video" });
    const dialog = player.closest("dialog")!;
    // jsdom has no media playback or modal dialog lifecycle.
    dialog.showModal = () => dialog.setAttribute("open", "");
    dialog.close = () => dialog.removeAttribute("open");
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});

    expect(player).not.toHaveAttribute("src");
    expect(player).not.toHaveAttribute("autoplay");
    expect(player).toHaveAttribute("preload", "none");
    expect(player).toHaveAttribute("poster", "/film/resonance.webp");
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Resonance" })).toBe(dialog);
    expect(player).toHaveAttribute("src", "/film/resonance.mp4");
    expect(player).toHaveAttribute("playsinline");
    expect(player).toHaveAttribute("controls");
    expect(player.querySelector('track[kind="captions"]')).toHaveAttribute("src", "/film/resonance.en.vtt");
    expect(play).toHaveBeenCalledOnce();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close film" }));
    expect(pause).toHaveBeenCalledOnce();
    fireEvent.click(trigger);
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(pause).toHaveBeenCalledTimes(2);
    expect(dialog.open).toBe(false);
    expect(future("Sponge")).toBeChecked();
    expect(address).toBe(before);
  });

  it("puts a future on the table and keeps it in the address", async () => {
    open();
    await ready();
    fireEvent.click(future("Sea gate"));
    expect(address).toBe("?future=gate");
    expect(screen.getByText(/A gate line 22 feet high holds it back. If a gate fails/)).toBeInTheDocument();
    expect(row("Buildings standing below the water", "Sea gate")).toMatch(/^0, or \d+ to \d+ if the gates fail$/);
  });

  it("runs every future through the same test", async () => {
    open("/futures?future=sponge");
    await ready();
    const before = row("Buildings standing below the water", "Sponge");
    fireEvent.change(screen.getAllByRole("combobox", { name: "Water in the harbor" })[0], { target: { value: "ordinary" } });
    expect(address).toContain("sea=ordinary");
    expect(row("Buildings standing below the water", "Today")).not.toBe(before);
    for (const select of screen.getAllByRole("combobox", { name: "Water in the harbor" })) expect(select).toHaveValue("ordinary");
  });

  it("adds the visitor's own plan to the comparison, and a link brings it back", async () => {
    const view = open("/futures?future=door");
    await ready();
    fireEvent.change(screen.getByRole("slider", { name: "Painted white" }), { target: { value: "40" } });
    expect(future("Yours")).toBeChecked();
    expect(row("Roof turned planted or white", "Yours")).toBe("40%");
    const link = address;
    view.unmount();
    open(`/futures${link}`);
    await ready();
    expect(future("Yours")).toBeChecked();
    expect(row("Roof turned planted or white", "Yours")).toBe("40%");
  });

  it("never gives away more curb than there is", async () => {
    open("/futures?future=sponge");
    await ready();
    fireEvent.change(screen.getByRole("slider", { name: "Room to walk and sit" }), { target: { value: "100" } });
    const [, rain, walk] = /plan=(\d+)-(\d+)/.exec(address)!.map(Number);
    expect(rain + walk).toBeLessThanOrEqual(100);
  });

  it("falls back to today when the address makes no sense", async () => {
    open("/futures?future=utopia&plan=9-9-x&sea=%F0%9F%8C%8A&rain=-4");
    await ready();
    expect(future("Today")).toBeChecked();
    expect(screen.queryByRole("radio", { name: "Yours" })).toBeNull();
  });

  it("opens the statement a number leans on", async () => {
    open();
    await ready();
    const link = within(table("Energy used by large buildings in a year").closest(".fl-indicator") as HTMLElement).getByRole("link");
    const id = link.getAttribute("href")!.slice(1);
    const claim = document.getElementById(id) as HTMLDetailsElement;
    expect(claim.open).toBe(false);
    act(() => {
      window.location.hash = id;
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await waitFor(() => expect((document.getElementById(id) as HTMLDetailsElement).open).toBe(true));
  });

  it("links every source it cites to a record or a publication", async () => {
    open();
    await ready();
    const inside = [...document.querySelectorAll<HTMLAnchorElement>('main a[href^="#"]')].map((a) => a.getAttribute("href")!.slice(1));
    expect(inside.length).toBeGreaterThan(20);
    expect(inside.filter((id) => !document.getElementById(id))).toEqual([]);
  });

  it("shows what Christopher decided, and leaves the rest open", async () => {
    open();
    const heading = await screen.findByRole("heading", { name: "For Christopher to decide" });
    const section = within(heading.closest("section")!);
    const publish = within(section.getByRole("heading", { name: "Should this lab be published?" }).closest("li")!);
    expect(publish.getByText("Decided: yes, 2027-01-01.")).toBeInTheDocument();
    expect(publish.getByText(/Published as an experiment, with a footer link only\./)).toBeInTheDocument();
    expect(section.getAllByText("Open.")).toHaveLength(3);
  });
});

describe("when something is missing", () => {
  it("still compares without 3D drawing", async () => {
    open("/futures?future=sponge");
    await ready();
    // jsdom has no WebGL, so the table cannot be drawn here.
    expect(await screen.findByText(/This browser cannot draw the model/)).toBeInTheDocument();
    expect(row("Roof turned planted or white", "Sponge")).toBe("50%");
  });

  it("still compares when the shapes do not load", async () => {
    broken.add("scene");
    open();
    await ready();
    expect(await screen.findByText(/The model’s shapes did not load/)).toBeInTheDocument();
  });

  it("says so and recovers when the records do not load", async () => {
    broken.add("baseline");
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("The neighborhood’s records did not load.");
    broken.clear();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await ready();
  });
});

describe("the review room", () => {
  it("keeps readings in this browser and never fills them in", async () => {
    const view = open();
    await ready();
    expect(screen.getAllByRole("combobox", { name: /How does this finding bear/ }).every((s) => (s as HTMLSelectElement).value === "")).toBe(true);
    fireEvent.change(firstReading(), { target: { value: "against" } });
    expect(localStorage.getItem(REVIEW_KEY)).toContain("against");
    view.unmount();
    open();
    await ready();
    expect(firstReading()).toHaveValue("against");
  });

  it("shows drafted readings only on request, and says nobody reviewed them", async () => {
    open();
    await ready();
    expect(screen.queryAllByText(/^Draft:/)).toHaveLength(0);
    fireEvent.click(screen.getByRole("checkbox", { name: /nobody has reviewed it/ }));
    expect(screen.queryAllByText(/^Draft:/).length).toBeGreaterThan(0);
    expect(firstReading()).toHaveValue("");
  });

  it("says when the browser will not keep them", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    open();
    await ready();
    fireEvent.change(firstReading(), { target: { value: "fits" } });
    expect(screen.getByText(/This browser will not keep your readings/)).toBeInTheDocument();
  });

  it("does not touch saved readings while the daily records are missing", async () => {
    const view = open();
    await ready();
    for (const select of screen.getAllByRole("combobox", { name: /How does this finding bear/ })) fireEvent.change(select, { target: { value: "fits" } });
    const saved = localStorage.getItem(REVIEW_KEY);
    view.unmount();
    broken.add("patterns");
    open();
    await ready();
    expect(await screen.findAllByText(/did not load/)).toHaveLength(2);
    expect(screen.queryAllByRole("combobox", { name: /How does this finding bear/ })).toHaveLength(0);
    expect(localStorage.getItem(REVIEW_KEY)).toBe(saved);
    broken.clear();
    const title = screen.getByRole("heading", { level: 1 });
    fireEvent.click(screen.getAllByRole("button", { name: "Try again" })[0]);
    // Only the missing file is fetched again, so the page stays where the reader left it.
    expect(title).toBeInTheDocument();
    await waitFor(() => expect(firstReading()).toHaveValue("fits"));
    expect(title).toBeInTheDocument();
  });

  it("offers earlier readings it cannot open as a file before they are replaced", async () => {
    const earlier = JSON.stringify({ schemaVersion: "futures-review/1", baselineHash: "sha256:old", readings: { retired: {} }, notes: {} });
    localStorage.setItem(REVIEW_KEY, earlier);
    open();
    await ready();
    expect(screen.getByText(/made with a different version of this page/)).toBeInTheDocument();
    const made: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((b) => (made.push(b as Blob), "blob:x"));
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    fireEvent.click(screen.getByRole("button", { name: "Save the earlier readings as a file" }));
    expect(made[0].size).toBe(earlier.length);
  });
});
