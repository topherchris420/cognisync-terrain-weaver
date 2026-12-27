import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { buildBrief, FT3_PER_M3, REFERENCE_SCENARIO } from "@/lib/agri/parkingFieldBrief";
import { outlineProblem } from "@/lib/agri/siteBrief";
import { lots } from "@/lib/city/lots";
import { urbanStudy } from "@/lib/city/urban";
import CityPage from "./CityPage";

vi.mock("@/components/AppNav", () => ({ AppNav: () => null }));

function LocationProbe() {
  return <span data-testid="current-query">{useLocation().search}</span>;
}

function open(at = "/city") {
  render(
    <MemoryRouter initialEntries={[at]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <LocationProbe />
      <CityPage />
    </MemoryRouter>
  );
  return () => screen.getByTestId("current-query").textContent!;
}

describe("Mannahatta × OpenCities", () => {
  it("centres each stop in DC, uses a real closed parking ring and exports the same separate estimates", () => {
    expect(lots).toHaveLength(3);
    for (const { site, source, stop } of lots) {
      expect(site.ring[0]).toEqual(site.ring[site.ring.length - 1]);
      expect(outlineProblem(site.ring.slice(0, -1))).toBeNull();
      expect(stop.at[0]).toBeCloseTo(38.877, 2);
      expect(stop.at[1]).toBeCloseTo(-77.01, 2);
      expect(source).toBe("https://www.openstreetmap.org/way/" + stop.id);
      expect(site.credit).toContain("ODbL 1.0");
      const result = buildBrief(site, REFERENCE_SCENARIO);
      if (!result.ok) throw new Error(result.problems.join());
      const brief = result.brief;
      const file = urbanStudy(brief, true, source);
      expect(file.format).toBe("mannahatta-urban-v1");
      expect(file.corners).toEqual(site.ring.slice(0, -1));
      expect(file.source).toContain(source);
      expect(file.rainIn).toBe(1);
      expect(file.baselineFt3).toBe(brief.baseline * FT3_PER_M3);
      expect(file.garden.retainedFt3).toBe((brief.baseline - brief.options[0].central) * FT3_PER_M3);
      expect(file.paving.retainedFt3).toBe((brief.baseline - brief.options[1].central) * FT3_PER_M3);
      expect(urbanStudy(brief, false, source)).toEqual({ ...file, trees: false });
      const own = urbanStudy({ ...brief, site: { ...site, name: "private name" } }, false);
      expect(own.source).toBe("User outline");
      expect(JSON.stringify(own)).not.toContain("private name");
    }
  });

  it("offers the field study only at the mapped Half Street stop", () => {
    open("/city?lot=48110941");
    const fieldLink = () => screen.queryByRole("link", { name: /Open field study/ });
    expect(fieldLink()).toHaveAttribute("href", "/city/half-street");
    fireEvent.click(screen.getByRole("button", { name: /L Street SW/ }));
    expect(fieldLink()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /L Street SE/ }));
    expect(fieldLink()).toBeNull();
  });

  it("works without a remote viewer, keeps the printout in sync and leaves trees unpriced", () => {
    const currentQuery = open();
    expect(document.querySelector("iframe")).toBeNull();
    const paper = screen.getByRole("article");
    const before = paper.textContent;
    fireEvent.click(screen.getByRole("checkbox"));
    expect(paper.textContent).toBe(before);
    fireEvent.click(screen.getByRole("button", { name: /L Street SE/ }));
    expect(paper).toHaveTextContent("L Street SE");
    fireEvent.change(screen.getByRole("slider"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Permeable paving" }));
    fireEvent.change(screen.getByRole("slider"), { target: { value: "45" } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2" } });
    const query = currentQuery();
    expect(query).toContain("lot=52299330");
    expect(query).toContain("garden=12&paving=45");
    expect(paper).toHaveTextContent("2.00 in");
    expect(paper.querySelector("footer a")).toHaveAttribute("href", "https://phaseroot.vercel.app/city" + query);
  });

  it("only accepts known stops from its own sandbox and preserves the comparison on failure", () => {
    const currentQuery = open();
    fireEvent.click(screen.getByRole("button", { name: "Explore in 3D" }));
    const frame = document.querySelector("iframe")!;
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts allow-popups");
    expect(frame.srcdoc).toContain("https://opencities.dev/opencities.js");
    const send = (type: string, value: unknown, source = frame.contentWindow, origin = "null") =>
      act(() => { window.dispatchEvent(new MessageEvent("message", { origin, source, data: { type, value } })); });
    send("ready", null);
    send("lot", "48102054", window);
    send("lot", "48102054", frame.contentWindow, "https://example.net");
    send("lot", "bad-id");
    send("building", { name: "Test building", at: [38.877, -77.01] });
    expect(screen.getByText(/Test building/)).toBeVisible();
    expect(currentQuery()).toBe("");
    send("lot", "48102054");
    expect(currentQuery()).toContain("lot=48102054");
    send("error", null);
    expect(document.querySelector("iframe")).toBeNull();
    expect(screen.getByRole("article")).toHaveTextContent("L Street SW");
    expect(screen.getByRole("button", { name: "Retry 3D" })).toBeEnabled();
  });

  it.each(["lot=unknown", "garden=100", "storm=heavy", "storm=own&depth=NaN", "paving=4"])("withholds the comparison for %s", (query) => {
    open("/city?" + query);
    expect(screen.getByRole("alert")).toBeVisible();
    expect(screen.queryByRole("article")).toBeNull();
  });
});
