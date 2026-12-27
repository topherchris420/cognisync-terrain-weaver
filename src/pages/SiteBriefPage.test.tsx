import { transferableAbortController } from "node:util";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeOutline, type LngLat } from "@/lib/agri/siteBrief";
import SiteBriefPage from "./SiteBriefPage";

vi.mock("@/components/AppNav", () => ({ AppNav: () => null }));

/** About 60 m by 40 m. */
const LOT: LngLat[] = [[-74.0025, 41.93], [-74.001777, 41.93], [-74.001777, 41.93036], [-74.0025, 41.93036]];
const mapProps = vi.fn();
vi.mock("@/components/brief/OutlineMap", () => ({
  default: (props: { corners: LngLat[]; onChange: (c: LngLat[], run?: string) => void; onSelect: (i: number) => void }) => {
    mapProps(props);
    const drag = (by: number) => props.onChange(props.corners.map(([lng, lat], i): LngLat => (i === 1 ? [lng + by, lat] : [lng, lat])), "drag");
    return (
      <>
        <button onClick={() => props.onChange([...props.corners, LOT[props.corners.length]])}>map tap</button>
        <button onClick={() => drag(0.0002)}>drag corner 2 further</button>
        <button onClick={() => props.onSelect(1)}>tap corner 2</button>
      </>
    );
  },
}));

const DAYS = 3653;
let gauge: { status?: number; ids: string[]; values: (i: number) => string };
let asked: string[];
let ground: { soil?: number; grade?: number };
const rainAsked = () => asked.filter((u) => u.startsWith("data.rcc-acis"));
beforeEach(() => {
  // React Router uses Node's Request in jsdom. Give it the matching native
  // AbortController so Node 24 accepts the signal during real navigation.
  vi.stubGlobal("AbortController", transferableAbortController().constructor);
  sessionStorage.clear();
  asked = [];
  ground = {};
  gauge = { ids: ["USC00305426"], values: (i) => (i === 0 ? "4.00" : i % 3 ? "0.00" : "0.40") };
  vi.stubGlobal("fetch", async (raw: string) => {
    const url = new URL(raw);
    asked.push(url.hostname + url.pathname + url.search);
    if (url.hostname.startsWith("nominatim")) return { ok: true, json: async () => [{ display_name: "12, Main Street, Kingston, New York, United States", lat: "41.93", lon: "-74.002" }] };
    if (url.hostname.startsWith("sdmdataaccess"))
      return ground.soil ? { ok: false, status: ground.soil } : { ok: true, json: async () => ({ Table: [["RvA", "Riverhead fine sandy loam", "A", "Well drained", null, null, "10"]] }) };
    if (url.hostname.startsWith("epqs")) return { ok: true, json: async () => ({ resolution: 1, attributes: { AcquisitionDate: "3/6/2022" } }) };
    if (url.hostname.startsWith("elevation")) {
      if (ground.grade) return { ok: false, status: ground.grade };
      const [cols, rows] = url.searchParams.get("size")!.split(",").map(Number);
      // Falls to the east.
      return { ok: true, arrayBuffer: async () => Float32Array.from({ length: cols * rows }, (_, i) => 100 - 0.05 * (i % cols)).buffer };
    }
    if (gauge.status) return { ok: false, status: gauge.status };
    const query = JSON.parse(url.searchParams.get("params")!);
    const meta = (id: string) => ({ name: `GAUGE ${id}`, ll: [-74.1, 41.8], sids: [`${id} 6`], valid_daterange: [["1940-01-01", "2026-12-21"]] });
    if (url.pathname === "/StnMeta") return { ok: true, json: async () => ({ meta: gauge.ids.map(meta) }) };
    return { ok: true, json: async () => ({ meta: meta(query.sid), data: Array.from({ length: DAYS }, (_, i) => ["d", gauge.values(i)]) }) };
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const Page = () => (
  <>
    <SiteBriefPage />
    <output data-testid="query">{useLocation().search}</output>
  </>
);
const open = (query = "") => {
  const router = createMemoryRouter([{ path: "*", element: <Page /> }], { initialEntries: [`/brief${query}`], future: { v7_relativeSplatPath: true } });
  return { router, ...render(<RouterProvider router={router} future={{ v7_startTransition: true }} />) };
};
const link = (extra: Record<string, string> = {}) => `?${new URLSearchParams({ outline: encodeOutline(LOT), name: "Main Street lot", ...extra })}`;
/** One in the phone's bar, one under the fields; the stylesheet shows one of them. */
const compareButton = () => {
  const both = screen.getAllByRole("button", { name: "Compare options" });
  expect(new Set(both.map((b) => (b as HTMLButtonElement).disabled)).size).toBe(1);
  return both[0];
};
const tap = async (times: number) => {
  for (let i = 0; i < times; i++) fireEvent.click(await screen.findByRole("button", { name: "map tap" }));
};
const sheet = (name = "Main Street lot") => screen.findByRole("article", { name });

describe("outlining a lot", () => {
  it("opens Madison Street without geocoding, transferring corners or screening the site", async () => {
    open("?site=madison");
    await screen.findByRole("button", { name: "map tap" });
    expect(mapProps).toHaveBeenLastCalledWith(expect.objectContaining({
      target: { center: [-73.9959592, 40.71195435], zoom: 18 },
      corners: [],
    }));
    expect(screen.getByLabelText("Name on the brief")).toHaveValue("88 Madison Street");
    expect(compareButton()).toBeDisabled();
    expect(screen.queryByRole("article")).toBeNull();
    expect(asked).toEqual([]);
  });

  it("goes from an address to a printable brief", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    const { router } = open("?find=12+Main+Street");
    expect(await screen.findByText(/Showing 12, Main Street/)).toBeInTheDocument();
    expect(screen.getByLabelText("Name on the brief")).toHaveValue("12 Main Street, Kingston");
    const compare = compareButton();
    expect(compare).toBeDisabled();
    for (let i = 0; i < 4; i++) fireEvent.click(await screen.findByRole("button", { name: "map tap" }));
    expect(screen.getByText(/ft²$/)).toHaveTextContent(/^25,[789]00 ft²$/);
    fireEvent.change(screen.getByLabelText(/Parking spaces/), { target: { value: "40" } });
    fireEvent.click(compare);

    const brief = await sheet("12 Main Street, Kingston");
    await screen.findByText(/Rain days come from GAUGE USC00305426/);
    expect(brief).toHaveTextContent("One parking count. 40 spaces, entered by the preparer and not checked against a second source.");
    expect(brief).toHaveTextContent("Pre-feasibility screening only. Not a drainage design, flood prediction, code-compliance determination, or infiltration guarantee.");
    expect(brief).toHaveTextContent("inside an outline drawn by hand on satellite imagery");
    expect(brief).toHaveTextContent("your local rule may differ");
    expect(brief).not.toHaveTextContent(/NYC DOT|Central Park|Flushing/);
    fireEvent.click(screen.getAllByRole("button", { name: "Print or save as PDF" })[0]);
    expect(print).toHaveBeenCalledOnce();

    // Back returns to the drawing, corners included.
    await waitFor(() => expect(screen.getByTestId("query").textContent).toContain("gauge=USC00305426"));
    await act(() => router.navigate(-1));
    expect(await screen.findByText(/inside 4 corners/)).toBeInTheDocument();
  });

  it("asks the address service once per submitted search, not per keystroke", async () => {
    open();
    const box = await screen.findByLabelText(/Address or place/);
    for (const value of ["1", "12", "12 Main"]) fireEvent.change(box, { target: { value } });
    expect(asked).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    await screen.findByText(/Showing 12, Main Street/);
    expect(asked).toHaveLength(1);
  });

  it("will not continue with an unreadable parking count", async () => {
    open(link({ edit: "1" }));
    fireEvent.change(await screen.findByLabelText(/Parking spaces/), { target: { value: "about 40" } });
    expect(screen.getByText(/Use a whole number/)).toBeInTheDocument();
    expect(compareButton()).toBeDisabled();
  });

  it("says beside Compare why an unreadable parking count stops it", async () => {
    open(link({ edit: "1" }));
    fireEvent.change(await screen.findByLabelText(/Parking spaces/), { target: { value: "about 40" } });
    expect(screen.getByText(/Check the number of parking spaces/)).toBeInTheDocument();
  });

  it("brings unfinished corners back after a reload, without asking for the address again", async () => {
    const first = open("?find=12+Main+Street");
    await screen.findByText(/Showing 12, Main Street/);
    await tap(4);
    first.unmount();
    asked = [];
    open("?find=12+Main+Street");
    expect(await screen.findByText(/inside 4 corners/)).toBeInTheDocument();
    expect(screen.getByText(/unfinished outline is back/)).toBeInTheDocument();
    expect(screen.getByLabelText("Name on the brief")).toHaveValue("12 Main Street, Kingston");
    expect(asked).toEqual([]);
  });

  it("starts clean at a new address", async () => {
    const first = open("?find=9+Broad+Street");
    await tap(4);
    first.unmount();
    open("?find=12+Main+Street");
    expect(await screen.findByText(/Showing 12, Main Street/)).toBeInTheDocument();
    expect(screen.getByText(/0 so far/)).toBeInTheDocument();
  });

  it("keeps no draft once the brief is made", async () => {
    const first = open("?find=12+Main+Street");
    await screen.findByText(/Showing 12, Main Street/);
    await tap(4);
    fireEvent.click(compareButton());
    await sheet("12 Main Street, Kingston");
    first.unmount();
    open();
    expect(await screen.findByText(/0 so far/)).toBeInTheDocument();
  });

  it("can take back Start over", async () => {
    open();
    await tap(4);
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    expect(screen.getByText(/0 so far/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo start over" }));
    expect(screen.getByText(/inside 4 corners/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    await tap(1);
    expect(screen.queryByRole("button", { name: "Undo start over" })).not.toBeInTheDocument();
  });

  it("undoes a drag without losing a corner", async () => {
    open();
    await tap(4);
    const drawn = screen.getByText(/ft²$/).textContent;
    fireEvent.click(screen.getByRole("button", { name: "drag corner 2 further" }));
    fireEvent.click(screen.getByRole("button", { name: "drag corner 2 further" }));
    expect(screen.getByText(/ft²$/).textContent).not.toBe(drawn);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText(/inside 4 corners/)).toBeInTheDocument();
    expect(screen.getByText(/ft²$/).textContent).toBe(drawn);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText(/inside 3 corners/)).toBeInTheDocument();
  });

  it("removes the corner that was tapped, and can put it back", async () => {
    open();
    await tap(4);
    expect(screen.queryByRole("button", { name: "Remove corner" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "tap corner 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove corner" }));
    expect(mapProps).toHaveBeenLastCalledWith(expect.objectContaining({ corners: [LOT[0], LOT[2], LOT[3]], selected: null }));
    expect(screen.queryByRole("button", { name: "Remove corner" })).not.toBeInTheDocument();
    const undo = screen.getByRole("button", { name: "Undo" });
    expect(undo).toHaveFocus();
    fireEvent.click(undo);
    expect(mapProps).toHaveBeenLastCalledWith(expect.objectContaining({ corners: LOT }));
  });

  it("lets go of a corner that is tapped twice", async () => {
    open();
    await tap(4);
    fireEvent.click(screen.getByRole("button", { name: "tap corner 2" }));
    fireEvent.click(screen.getByRole("button", { name: "tap corner 2" }));
    expect(screen.queryByRole("button", { name: "Remove corner" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start over" })).toBeEnabled();
  });

  it("does not offer to undo what it did not see drawn", async () => {
    open(link({ edit: "1" }));
    expect(await screen.findByText(/inside 4 corners/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    // The first change can be a removal. Undo has just come alive, and focus still has to reach it.
    fireEvent.click(await screen.findByRole("button", { name: "tap corner 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove corner" }));
    expect(screen.getByRole("button", { name: "Undo" })).toHaveFocus();
  });

  it("names the lot after the latest address, unless the preparer named it", async () => {
    open("?site=madison");
    const find = async () => {
      fireEvent.change(screen.getByLabelText(/Address or place/), { target: { value: "12 Main Street" } });
      fireEvent.click(screen.getByRole("button", { name: "Find" }));
      await screen.findByText(/Showing 12, Main Street/);
    };
    await find();
    const name = screen.getByLabelText("Name on the brief");
    expect(name).toHaveValue("12 Main Street, Kingston");
    fireEvent.change(name, { target: { value: "North lot" } });
    await find();
    await waitFor(() => expect(name).toHaveValue("North lot"));
  });

  it("says so when a link’s outline is damaged, and shows no numbers", async () => {
    open("?outline=broken!&name=Main+Street+lot");
    expect(await screen.findByRole("alert")).toHaveTextContent("outline could not be read, so no brief was made");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });
});

describe("a brief for your own lot", () => {
  it("reopens to the same numbers from its printed link", async () => {
    const first = open(link({ storm: "max", garden: "9" }));
    const brief = await sheet();
    await waitFor(() => expect(brief).toHaveTextContent(/NOAA gauge USC00305426/));
    const printed = within(brief).getByRole("link", { name: /brief\?/ }).getAttribute("href")!;
    const table = within(brief).getByRole("table").textContent;
    first.unmount();
    asked = [];
    open(new URL(printed).search);
    await waitFor(async () => expect(within(await sheet()).getByRole("table").textContent).toBe(table));
    // The link names its gauge, so no other gauge is searched for.
    expect(rainAsked().length).toBeGreaterThan(0);
    expect(rainAsked().every((u) => u.includes("StnData") && u.includes("USC00305426"))).toBe(true);
  });

  it("goes to the sheet from the top of the page, without a new address", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    open(link());
    const brief = await sheet();
    const before = screen.getByTestId("query").textContent;
    fireEvent.click(screen.getByRole("link", { name: "See the brief" }));
    expect(scroll).toHaveBeenCalledOnce();
    expect(document.activeElement).toContainElement(brief);
    expect(screen.getByTestId("query").textContent).toBe(before);
  });

  it("does not print until the rain record has settled", async () => {
    open(link());
    expect(screen.getAllByRole("button", { name: "Print or save as PDF" })[0]).toBeDisabled();
    await screen.findByText(/Rain days come from/);
    expect(screen.getAllByRole("button", { name: "Print or save as PDF" })[0]).toBeEnabled();
  });

  it("says no count was supplied instead of estimating spaces", async () => {
    open(link());
    const brief = await sheet();
    expect(brief).toHaveTextContent("No parking count. None was supplied, so none is shown.");
    expect(brief).toHaveTextContent(/no count supplied/);
    expect(brief).not.toHaveTextContent(/spaces by area/);
  });

  it("offers a retry when the rain service fails, and keeps the published storm", async () => {
    gauge.status = 503;
    open(link());
    expect(await screen.findByRole("alert")).toHaveTextContent("did not answer. The first inch still works.");
    expect(await sheet()).toHaveTextContent("The first inch, 1.00 in (25.4 mm)");
    fireEvent.click(screen.getByRole("radio", { name: /The wettest day/ }));
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Print or save as PDF" })[0]).toBeDisabled();
    gauge.status = undefined;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await sheet()).toHaveTextContent("The wettest day, 4.00 in (101.6 mm)");
  });

  it("looks up the soil and slope, and prints them as records", async () => {
    open(link());
    const brief = await sheet();
    await waitFor(() => expect(brief).toHaveTextContent("USDA soil map: Riverhead fine sandy loam (RvA), hydrologic group A, well drained."));
    await waitFor(() => expect(brief).toHaveTextContent(/USGS lidar, 2022: falls about \d\.\d% to the east/));
    expect(brief).toHaveTextContent("Soil and slope are untested and change no number.");
    expect(brief).toHaveTextContent("with the garden on the low side");
    expect(within(brief).getByRole("img", { name: /The ground falls to the east/ })).toBeInTheDocument();
  });

  it("still makes the brief when soil and slope fail, says so on the page, and offers a retry", async () => {
    ground = { soil: 500, grade: 502 };
    open(link());
    const brief = await sheet();
    expect(await screen.findByText(/The USDA soil map and USGS lidar did not answer/)).toBeInTheDocument();
    expect(brief).toHaveTextContent("USDA soil map: the service did not answer, so no soil is shown.");
    expect(brief).not.toHaveTextContent("on the low side");
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Print or save as PDF" })[0]).toBeEnabled());
    ground = {};
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(brief).toHaveTextContent("Riverhead fine sandy loam"));
  });

  it("keeps the preparer’s storm and costs while the outline is edited", async () => {
    const typed = { storm: "own", depth: "4.5", basis: "County manual", garden: "6", paving: "30", gardencost: "22", pavingcost: "14.5" };
    open(link(typed));
    expect(await sheet()).toHaveTextContent("Basis: “County manual”, as entered by the preparer and not checked.");
    fireEvent.click(screen.getByRole("link", { name: "Edit the outline" }));
    await screen.findByLabelText("Name on the brief");
    fireEvent.click(compareButton());
    const brief = await sheet();
    expect(brief).toHaveTextContent("The preparer’s storm, 4.50 in (114.3 mm)");
    expect(brief).toHaveTextContent("$14.50/ft², the preparer’s");
  });

  it("never swaps in another gauge for the one a link names", async () => {
    gauge.values = () => "M";
    open(link({ gauge: "USC00305426" }));
    expect(await screen.findByText(/gauge named in this link has no usable record/)).toBeInTheDocument();
    expect(asked.some((u) => u.includes("StnMeta"))).toBe(false);
  });
});
