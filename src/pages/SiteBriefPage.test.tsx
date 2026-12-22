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
  default: (props: { corners: LngLat[]; onChange: (c: LngLat[]) => void }) => {
    mapProps(props);
    return <button onClick={() => props.onChange([...props.corners, LOT[props.corners.length]])}>map tap</button>;
  },
}));

const DAYS = 3653;
let gauge: { status?: number; ids: string[]; values: (i: number) => string };
let asked: string[];
beforeEach(() => {
  asked = [];
  gauge = { ids: ["USC00305426"], values: (i) => (i === 0 ? "4.00" : i % 3 ? "0.00" : "0.40") };
  vi.stubGlobal("fetch", async (raw: string) => {
    const url = new URL(raw);
    asked.push(url.hostname + url.pathname + url.search);
    if (url.hostname.startsWith("nominatim")) return { ok: true, json: async () => [{ display_name: "12, Main Street, Kingston, New York, United States", lat: "41.93", lon: "-74.002" }] };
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
const sheet = (name = "Main Street lot") => screen.findByRole("article", { name });

describe("outlining a lot", () => {
  it("goes from an address to a printable brief", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    const { router } = open("?find=12+Main+Street");
    expect(await screen.findByText(/Showing 12, Main Street/)).toBeInTheDocument();
    expect(screen.getByLabelText("Name on the brief")).toHaveValue("12 Main Street, Kingston");
    const compare = screen.getByRole("button", { name: "Compare options" });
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
    expect(screen.getByRole("button", { name: "Compare options" })).toBeDisabled();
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
    expect(asked.every((u) => u.includes("StnData") && u.includes("USC00305426"))).toBe(true);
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

  it("never swaps in another gauge for the one a link names", async () => {
    gauge.values = () => "M";
    open(link({ gauge: "USC00305426" }));
    expect(await screen.findByText(/gauge named in this link has no usable record/)).toBeInTheDocument();
    expect(asked.some((u) => u.includes("StnMeta"))).toBe(false);
  });
});
