import { readFileSync } from "node:fs";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { lazy, Suspense } from "react";
import { BrowserRouter, Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Fixture, ParkingData } from "@/lib/agri/fixtures";
import { formatUsd } from "@/lib/agri/format";
import { retrofitCost, stormCapture } from "@/lib/agri/gi";
import { formatVolume, PARKING_FIELD_OPTIONS, percent } from "@/lib/agri/parkingFieldBrief";
import ParkingFieldBriefPage from "./ParkingFieldBriefPage";
import ParkingLotDemo from "./ParkingLotDemo";

// The navigation bar brings optics state this page does not use.
vi.mock("@/components/AppNav", () => ({ AppNav: () => null }));

const load = () => JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8")) as Fixture<ParkingData>;
let fixture: Fixture<ParkingData>;

const Where = () => <output data-testid="query">{useLocation().search}</output>;
const open = (query = "") =>
  render(
    <MemoryRouter initialEntries={[`/demos/parking-lot/brief${query}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ParkingFieldBriefPage />
      <Where />
    </MemoryRouter>
  );
const sheet = () => screen.findByRole("article", { name: "Flushing #2 Municipal Parking Field" });
const row = (brief: HTMLElement, name: string) =>
  within(within(brief).getByRole("row", { name: new RegExp(`^${name}`) }))
    .getAllByRole("cell")
    .map((c) => c.textContent);
const slider = (name: RegExp) => screen.getByRole("slider", { name });

beforeEach(() => {
  fixture = load();
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => fixture })));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Create a field brief", () => {
  it("does not pull a visitor back who follows a link right after moving a slider", async () => {
    window.history.replaceState(null, "", "/demos/parking-lot/brief");
    let arrive = () => {};
    const Next = lazy(() => new Promise<{ default: () => JSX.Element }>((done) => { arrive = () => done({ default: () => <h1>Next page</h1> }); }));
    render(
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/demos/parking-lot/brief" element={<><Link to="/next">Leave</Link><ParkingFieldBriefPage /></>} />
            <Route path="/next" element={<Next />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    );
    await sheet();
    fireEvent.change(slider(/Rain garden/), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("link", { name: "Leave" }));
    // The next page is still loading when the delayed address update comes due.
    await new Promise((r) => setTimeout(r, 400));
    arrive();
    expect(await screen.findByRole("heading", { name: "Next page" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/next");
    window.history.replaceState(null, "", "/");
  });

  it("prints the numbers the model gives for the scenario on screen", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    open();
    const brief = await sheet();
    const todayBefore = row(brief, "Runoff leaving")[0];
    const pavingBefore = row(brief, "Runoff leaving")[2];
    fireEvent.change(slider(/Rain garden/), { target: { value: "8" } });

    const area = fixture.data.site.areaM2;
    const allocation = { ...PARKING_FIELD_OPTIONS[0].allocation, footprintShare: 0.08 };
    const model = stormCapture(area, 25.4, [allocation]);
    const ft3 = (m3: number) => formatVolume({ baseline: model.baselineRunoffM3 }, m3);
    const kept = ft3(model.baselineRunoffM3 - model.retrofitRunoffM3);
    expect(kept).toBe(new Intl.NumberFormat("en-US").format(Math.round(((model.baselineRunoffM3 - model.retrofitRunoffM3) * 35.3147) / 10) * 10));
    const cost = formatUsd(retrofitCost(area, [allocation]).total.central);

    const leaving = row(brief, "Runoff leaving");
    expect(leaving[0]).toBe(todayBefore);
    expect(leaving[2]).toBe(pavingBefore);
    expect(leaving[1]).toBe(`${ft3(model.retrofitRunoffM3)} ft³ ${Math.round(model.retrofitRunoffM3)} m³`);
    expect(row(brief, "Runoff kept out")[1]).toBe(`${kept} ft³ ${percent(model.reductionShare)} of today’s`);
    expect(row(brief, "Construction cost")[1]).toContain(cost);
    // The line beside the slider repeats the sheet, not a second calculation.
    expect(slider(/Rain garden/)).toHaveAccessibleDescription(`Keeps out ${kept} of ${ft3(model.baselineRunoffM3)} ft³, for about ${cost}.`);
    expect(slider(/Rain garden/)).toHaveAttribute("aria-valuetext", expect.stringContaining("8%"));

    fireEvent.click(screen.getAllByRole("button", { name: "Print or save as PDF" })[0]);
    expect(print).toHaveBeenCalledOnce();
  });

  it("puts a link on the page that reopens the same numbers", async () => {
    const first = open();
    await sheet();
    fireEvent.change(slider(/Permeable/), { target: { value: "22" } });
    fireEvent.click(screen.getByRole("radio", { name: /A heavy day/ }));
    const printed = within(await sheet()).getByRole("link", { name: /brief\?/ }).getAttribute("href")!;
    const table = within(await sheet()).getByRole("table").textContent;
    const query = new URL(printed).search;
    await waitFor(() => expect(screen.getByTestId("query").textContent).toBe(query));
    first.unmount();
    open(query);
    expect(within(await sheet()).getByRole("table").textContent).toBe(table);
  });

  it("keeps the boundary, both parking counts and the sources on the sheet", async () => {
    open();
    const brief = await sheet();
    expect(brief).toHaveTextContent("Pre-feasibility screening only. Not a drainage design, flood prediction, code-compliance determination, or infiltration guarantee.");
    expect(brief).toHaveTextContent(/Parking counts disagree\. NYC DOT lists 82 spaces, with 4 accessible and 8 fast-charging \(checked December 11, 2026\)\. OpenStreetMap, which supplies the outline, lists 87 \(retrieved December 11, 2026\)/);
    expect(brief).toHaveTextContent("Schematic, not surveyed.");
    for (const group of ["Model estimates each figure rounded on its own", "Assumptions", "Hypothetical change"]) expect(within(brief).getByRole("rowheader", { name: group })).toBeInTheDocument();
    expect(within(within(brief).getByRole("region", { name: "Check on site" })).getAllByRole("listitem")).toHaveLength(6);
  });

  it.each(["?garden=40", "?garden=abc", "?paving=0", "?storm=hurricane"])("shows no numbers and cannot print for %s", async (query) => {
    open(query);
    expect(await screen.findByRole("alert")).toHaveTextContent("No brief for this scenario");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(document.querySelector(".field-page")!.textContent).not.toMatch(/\d (ft³|m³)/);
    for (const b of screen.getAllByRole("button", { name: "Print or save as PDF" })) expect(b).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Reset to the reference options" }));
    expect(await sheet()).toBeInTheDocument();
  });

  it("withholds the brief when the site data has no area", async () => {
    Object.assign(fixture.data.site, { areaM2: null });
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("The lot area is missing from the site data.");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  it("says so when there is no second parking count", async () => {
    delete fixture.data.site.osmTags.capacity;
    open();
    const brief = await sheet();
    expect(brief).toHaveTextContent("OpenStreetMap has no usable count to compare");
    expect(brief).not.toHaveTextContent("Parking counts disagree");
  });

  it("takes the preparer’s storm and cost, and withholds the page while one is unusable", async () => {
    open();
    await sheet();
    fireEvent.click(screen.getByRole("radio", { name: /Your own depth/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your storm needs a depth from 0.1 to 20 inches.");
    fireEvent.change(screen.getByLabelText("Rain depth"), { target: { value: "4.5" } });
    fireEvent.change(screen.getByLabelText("Where it comes from"), { target: { value: "10-year, 24-hour, NOAA Atlas 14" } });
    const brief = await sheet();
    expect(brief).toHaveTextContent("The preparer’s storm, 4.50 in (114.3 mm)");
    expect(brief).toHaveTextContent("Basis: “10-year, 24-hour, NOAA Atlas 14”, as entered by the preparer and not checked.");
    const garden = screen.getByLabelText("Rain garden");
    fireEvent.change(garden, { target: { value: "cheap" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Your rain garden cost needs to be from $1 to $500 per ft².");
    expect(garden).toHaveAttribute("aria-invalid", "true");
    expect(screen.getAllByRole("button", { name: "Print or save as PDF" })[0]).toBeDisabled();
    fireEvent.change(garden, { target: { value: "" } });
    expect(row(await sheet(), "Unit cost")[1]).toBe("$18/ft² ($10–40)");
    fireEvent.click(screen.getByRole("button", { name: /Reset/ }));
    expect(await sheet()).toHaveTextContent("The first inch, 1.00 in (25.4 mm)");
  });

  it("shows the math behind the numbers and hands it over as a spreadsheet", async () => {
    open();
    const kept = row(await sheet(), "Runoff kept out")[1];
    const saved = vi.fn((_: Blob) => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: saved, revokeObjectURL: vi.fn() }));
    fireEvent.click(screen.getByRole("radio", { name: "The math" }));
    const math = await sheet();
    const worked = row(math, "Runoff kept out")[0];
    expect(Math.round(Number(worked.replace(/[^\d]/g, "")) / 10) * 10).toBe(Number(kept.split(" ")[0].replace(",", "")));
    expect(math).toHaveTextContent("Q = (P − Ia)² ÷ (P − Ia + S)");
    expect(math).toHaveTextContent("Pre-feasibility screening only. Not a drainage design");
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    fireEvent.click(screen.getAllByRole("button", { name: "Download the spreadsheet" })[0]);
    expect(saved.mock.calls[0][0].type).toContain("spreadsheetml");
  });

  it("prints the aerial to mark up only once the photograph has settled", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => ({ ok: true, json: async () => (url.includes("tilemap") ? { data: [1] } : fixture) })));
    open();
    await sheet();
    fireEvent.click(screen.getByRole("radio", { name: "Aerial to mark up" }));
    const page = await sheet();
    expect(page).toHaveTextContent("Not a survey or construction drawing.");
    expect(within(page).getByRole("img", { name: /at 1 inch to 40 feet\. The ground falls to the southeast/ })).toBeInTheDocument();
    const print = screen.getAllByRole("button", { name: "Print or save as PDF" })[0];
    expect(print).toBeDisabled();
    const tiles = await waitFor(() => {
      const found = [...page.querySelectorAll("image")];
      expect(found.length).toBeGreaterThan(8);
      return found;
    });
    tiles.slice(1).forEach((t) => fireEvent.load(t));
    expect(print).toBeDisabled();
    fireEvent.error(tiles[0]);
    expect(print).toBeEnabled();
    expect(page).toHaveTextContent("Some or all of the photograph did not load.");
  });

  it("is the primary action on the Queens page and carries the chosen storm", async () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ParkingLotDemo />
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole("radio", { name: /A heavy day/ }));
    const [primary] = screen.getAllByRole("link", { name: "Create a field brief" });
    expect(primary).toHaveClass("demo-button");
    expect(primary).toHaveAttribute("href", "/demos/parking-lot/brief?storm=heavy");
  });
});
