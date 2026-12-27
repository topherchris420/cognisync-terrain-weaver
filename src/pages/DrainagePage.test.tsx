import { readFileSync } from "node:fs";
import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import DrainagePage from "./DrainagePage";

vi.mock("@/components/AppNav", () => ({ AppNav: () => null }));
const open = (query = "") => {
  const Location = () => <span data-testid="url">{useLocation().search}</span>;
  render(
    <MemoryRouter initialEntries={["/drainage" + query]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <DrainagePage />
      <Location />
    </MemoryRouter>
  );
};
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const results = () => document.getElementById("dr-results")!;
const report = () => document.querySelector(".dr-paper")!;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Drainage study", () => {
  it("links to the build's guide and serves the two public examples separately from project records", () => {
    open("?lot=measured&name=Yard&area=18000");
    const guide = screen.getByRole("link", { name: "Field guide" });
    expect(guide.getAttribute("href")).toMatch(/\/blob\/(?:main|[a-f0-9]{7,40})\/docs\/product\/drainage\.md$/i);
    expect(guide).toHaveAttribute("rel", "noopener noreferrer");
    expect(guide).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: "Example study (PDF)" })).toHaveAttribute("download", "half-street-drainage.pdf");
    expect(screen.getByRole("link", { name: "Example provider worksheet (PDF)" })).toHaveAttribute("download", "half-street-provider-worksheet.pdf");
    expect(report()).not.toHaveTextContent("Half Street");
  });

  it("routes a recovery trial back through the shared pipe and reports both emptying times", () => {
    open();
    click("Drainage design");
    expect(results()).toHaveTextContent("Storage remains occupied");
    fill("Downstream flow limit", "0.05");
    expect(screen.queryByRole("button", { name: "Test underdrain rates" })).toBeNull();
    expect(results()).toHaveTextContent("cannot carry these rates together");
    fill("Downstream flow limit", "2");
    click("Test underdrain rates");
    expect(screen.getByLabelText("Garden underdrain")).toHaveValue("0.019");
    expect(screen.getByLabelText("Paving underdrain")).toHaveValue("0.035");
    expect(results()).not.toHaveTextContent("Storage remains occupied");
    expect(report()).toHaveTextContent("Empty after rain");
    expect(report()).not.toHaveTextContent("Storage remains occupied");
  });

  it("accepts a measured area with no map or NWS lookup and keeps the code scope open", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    open();
    fireEvent.click(screen.getByText("Enter a measured area"));
    fill("Site label", "Yard B");
    fill("Measured catchment area", "5");
    click("Start measured study");
    expect(screen.getByRole("alert")).toHaveTextContent("1,000 to 435,600");
    fill("Measured catchment area", "18000");
    click("Start measured study");
    await screen.findByRole("heading", { name: "Yard B" });
    expect(screen.getByTestId("url")).toHaveTextContent("lot=measured&name=Yard+B&area=18000");
    expect(screen.queryByRole("button", { name: "Use 24-hour NWS forecast" })).toBeNull();
    expect(report()).toHaveTextContent("18,000 ft²");
    expect(report()).toHaveTextContent("Area supplied by the preparer");
    click("Code checks");
    expect(screen.getByLabelText("Jurisdiction and rule")).toHaveValue("unknown");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("protects unsaved edits during navigation and keeps rule references in a separate tab", () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    const leave = vi.spyOn(window, "confirm").mockReturnValue(false);
    open();
    const reload = () => window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    expect(reload()).toBe(true);
    fill("Rain depth", "5.75");
    expect(reload()).toBe(false);
    click("Code checks");
    expect(within(results()).getByRole("link", { name: /21 DCMR/ })).toHaveAttribute("target", "_blank");
    const queens = screen.getByRole("link", { name: "Try Queens" });
    fireEvent.click(queens);
    expect(leave).toHaveBeenCalledOnce();
    expect(screen.getByTestId("url")).toBeEmptyDOMElement();
    click("Flood prediction");
    expect(screen.getByLabelText("Rain depth")).toHaveValue("5.75");
    click("Reset study…");
    click("Reset study");
    expect(reload()).toBe(true);
    expect(screen.getByLabelText("Rain depth")).toHaveValue("4");
  });

  it("predicts ponding offline, updates the printed study and blocks invalid inputs", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    open();
    expect(screen.getByRole("heading", { name: "Half Street SW" })).toBeVisible();
    expect(results()).toHaveTextContent("Ponding below threshold");
    expect(results()).toHaveTextContent("2.31 in");
    fill("Inlet blocked", "100");
    expect(results()).toHaveTextContent("Spill elevation reached");
    expect(report()).toHaveTextContent("100% inlet blockage");
    expect(report()).toHaveTextContent("6,869 ft³");
    click("Print report");
    expect(print).toHaveBeenCalledOnce();
    fill("Rain depth", "");
    expect(screen.getByRole("alert")).toHaveTextContent("Rain depth");
    expect(screen.getByRole("button", { name: "Save study" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Print report" })).toBeDisabled();
    expect(report()).not.toHaveTextContent("6,869");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("brings the current design into the evidence views, without granting an approval or leaking notes", () => {
    open();
    click("Drainage design");
    fill("Garden footprint", "9");
    expect(screen.getByRole("alert")).toHaveTextContent("Count each part once");
    fill("Asphalt to garden", "26");
    expect(results()).toHaveTextContent("Water balance");
    click("Code checks");
    for (const [label, value] of Object.entries({
      "Total soil disturbance": "5000",
      "Impervious cover": "2500",
      "Compacted cover": "1000",
      "Stormwater practice cover": "500",
      "On-site retention": "1500",
      "Eligible off-site retention": "0",
      "Credit calculation or plan reference": "Private plan A",
    }))
      fill(label, value);
    expect(results()).toHaveTextContent("Review needed");
    fireEvent.click(screen.getByLabelText(/I checked this rule/));
    expect(results()).toHaveTextContent("Shortfall found");
    fill("Eligible off-site retention", "1000");
    expect(results()).toHaveTextContent("Selected checks met");
    expect(report()).toHaveTextContent("Private plan A");
    expect(screen.getByTestId("url")).not.toHaveTextContent("Private");
    click("Infiltration");
    expect(results()).toHaveTextContent("No guarantee recorded");
    const garden = within(screen.getByText("Rain garden tests").parentElement!);
    fireEvent.click(garden.getByText("Rain garden tests"));
    for (const [label, value] of Object.entries({
      "Stabilized test rates": "1.6,1.2",
      "Test date": "2020-01-01",
      "Valid through": "2099-01-01",
      "Tester, method and report": "Private test B",
    }))
      fireEvent.change(garden.getByLabelText(label), { target: { value } });
    expect(results()).not.toHaveTextContent("0.6 in/h");
    fireEvent.click(garden.getByLabelText(/qualified reviewer/));
    expect(results()).toHaveTextContent("0.6 in/h");
    expect(report()).toHaveTextContent("Private test B");
    expect(screen.getByTestId("url")).not.toHaveTextContent("Private");
    fireEvent.click(garden.getByLabelText(/installed work/));
    fireEvent.change(garden.getByLabelText("Stabilized test rates"), { target: { value: "1.5,1.2" } });
    expect(garden.getByLabelText(/qualified reviewer/)).not.toBeChecked();
    expect(garden.getByLabelText(/installed work/)).not.toBeChecked();
    expect(results()).not.toHaveTextContent("0.6 in/h");
    fireEvent.click(garden.getByLabelText(/qualified reviewer/));
    fireEvent.click(screen.getByText("Provider guarantee"));
    fireEvent.click(screen.getByLabelText(/I checked this signed document/));
    fill("Promised minimum at every base", "1.2");
    expect(screen.getByLabelText(/I checked this signed document/)).not.toBeChecked();
    click("Drainage design");
    fill("Pipe diameter", "15");
    expect(report()).toHaveTextContent("Review needed");
    expect(report()).not.toHaveTextContent("0.6 in/h");
  });

  it("reports network failure and does not turn the last entered storm into a forecast", async () => {
    const request = vi.fn(async () => ({ ok: false, status: 503 }));
    vi.stubGlobal("fetch", request);
    open();
    fill("Rain depth", "3.1");
    click("Use 24-hour NWS forecast");
    expect(await screen.findByRole("alert")).toHaveTextContent("HTTP 503");
    expect(screen.getByLabelText("Rain depth")).toHaveValue("3.1");
    expect(results()).toHaveTextContent("3.1 in");
    expect(report()).not.toHaveTextContent("NWS precipitation forecast");
    expect(request).toHaveBeenCalledOnce();
  });
  it("prints an unsigned provider worksheet with layout targets but no private evidence", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    open();
    click("Infiltration");
    fireEvent.click(screen.getByText("Provider guarantee"));
    fill("Provider", "Private company");
    click("Print provider worksheet");
    const sheet = document.querySelector(".dr-provider")!;
    expect(sheet).toHaveTextContent("0.542 in/h");
    expect(sheet).toHaveTextContent("0.197 in/h");
    expect(sheet).not.toHaveTextContent("Private company");
    expect(report()).toHaveTextContent("Private company");
    expect(screen.getByRole("main")).toHaveAttribute("data-print", "provider");
    fireEvent(window, new Event("afterprint"));
    expect(screen.getByRole("main")).not.toHaveAttribute("data-print");
    click("Print report");
    expect(print).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("main")).toHaveAttribute("data-print", "report");
  });

  it("labels the issued forecast and restores the manual storm", async () => {
    const time = new Date();
    const point = { properties: { gridId: "LWX", gridX: 98, gridY: 71 } };
    const frame = {
      properties: {
        updateTime: time.toISOString(),
        quantitativePrecipitation: { uom: "wmoUnit:mm", values: [{ validTime: time.toISOString() + "/P2D", value: 50.8 }] },
      },
    };
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({ ok: true, json: async () => point })
        .mockResolvedValueOnce({ ok: true, json: async () => frame })
    );
    open();
    click("Use 24-hour NWS forecast");
    await screen.findByRole("button", { name: "Refresh NWS rain" });
    expect(report()).toHaveTextContent("Grid LWX/98,71");
    expect(report()).toHaveTextContent("1 in over 24 h");
    click("Return to entered storm");
    expect(screen.getByLabelText("Rain depth")).toHaveValue("4");
    expect(report()).toHaveTextContent("4 in over 2 h");
  });

  it("reopens Queens without coupling the illustrative storm to code rainfall", async () => {
    const fixture = JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => fixture }))
    );
    open("?lot=queens&layout=permeable&storm=own&depth=3.75&paving=45");
    await waitFor(() => expect(screen.getByLabelText("Rain depth")).toHaveValue("3.75"));
    click("Drainage design");
    expect(screen.getByLabelText("Paving footprint")).toHaveValue("45");
    expect(screen.getByLabelText("Garden footprint")).toHaveValue("0");
    click("Code checks");
    expect(screen.getByLabelText("Jurisdiction and rule")).toHaveValue("nyc");
    expect(results()).toHaveTextContent("1.5 ÷ 12");
    expect(results()).toHaveTextContent("Review needed");
  });

  it("never falls back from a damaged outline to a real example", () => {
    open("?outline=broken");
    expect(screen.getByRole("alert")).toHaveTextContent("No prediction was made");
    expect(screen.queryByRole("button", { name: "Print report" })).toBeNull();
  });
  it("loads local rain with observations without a weather request and returns to the original storm", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    open();
    const upload = (text: string) =>
      fireEvent.change(screen.getByLabelText("Choose a storm CSV"), {
        target: { files: [{ name: "local.csv", size: text.length, text: async () => text }] },
      });
    fireEvent.click(screen.getByText("Use a local storm CSV"));
    upload("minute,rain_in\n60,");
    expect(await screen.findByRole("alert")).toHaveTextContent("Your existing storm is unchanged");
    expect(screen.getByLabelText("Rain depth")).toHaveValue("4");
    upload("minute,rain_in,observed_depth_in\n30,0,1.5\n60,0,0.5\n");
    await screen.findByRole("button", { name: "Return to entered storm" });
    expect(results()).toHaveTextContent("Mean absolute error 1 in");
    expect(report()).toHaveTextContent("local.csv");
    expect(screen.getByTestId("url")).not.toHaveTextContent("local.csv");
    click("Return to entered storm");
    expect(screen.getByLabelText("Rain depth")).toHaveValue("4");
    expect(results()).not.toHaveTextContent("Reported depth comparison");
    expect(fetch).not.toHaveBeenCalled();
  });
});
