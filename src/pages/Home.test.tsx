import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FrontDoor } from "@/App";
import { buildFieldBrief, formatStormDepth, formatVolume, REFERENCE_SCENARIO } from "@/lib/agri/parkingFieldBrief";

vi.mock("@/components/AppNav", () => ({ AppNav: () => null }));
vi.mock("@/pages/Analyze", () => ({ default: () => null }));

const fixture = JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8"));
beforeEach(() => vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => fixture })));
afterEach(() => vi.unstubAllGlobals());

const Where = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
};
const open = (at = "/") =>
  render(
    <MemoryRouter initialEntries={[at]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Where />
      <Routes>
        <Route path="/" element={<FrontDoor />} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>
  );

describe("front page", () => {
  it("sends an address to the outline step", async () => {
    open();
    fireEvent.change(await screen.findByLabelText(/Address or place/), { target: { value: " 12 Main St, Kingston NY " } });
    fireEvent.click(screen.getByRole("button", { name: "Find the lot" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/brief?find=12+Main+St%2C+Kingston+NY");
  });

  it("keeps the survey art decorative and provides a direct path to the lot", async () => {
    open();
    const jump = await screen.findByRole("link", { name: "See the Queens lot" });
    expect(jump).toHaveAttribute("href", "#story-outline");
    expect(document.getElementById("story-outline")).toHaveTextContent("Outline the pavement");
    expect(document.querySelector(".story-survey")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("button", { name: "Find the lot" })).toBeEnabled();
  });

  it("shows the brief’s own numbers, live, and opens that scenario", async () => {
    open();
    fireEvent.change(await screen.findByRole("slider"), { target: { value: "9" } });
    const result = buildFieldBrief(fixture, { ...REFERENCE_SCENARIO, edgesPct: 9 });
    if (!result.ok) throw new Error();
    const { brief } = result;
    const story = document.querySelector(".story")!;
    for (const m3 of [brief.baseline, brief.options.find((o) => o.id === "edges")!.central]) expect(story).toHaveTextContent(`${formatVolume(brief, m3)} ft³`);
    expect(story).toHaveTextContent(formatStormDepth(25.4));
    expect(screen.getByRole("link", { name: "Open this brief" })).toHaveAttribute("href", "/demos/parking-lot/brief?storm=inch&garden=9&paving=30");
  });

  it("states the limits and publishes the failed flood test", async () => {
    open();
    const limits = await screen.findByRole("region", { name: "What it can’t tell you" });
    expect(limits).toHaveTextContent(/not a drainage design, a flood prediction, a code-compliance determination or an infiltration guarantee/);
    expect(limits).toHaveTextContent(/did worse than simple low elevation/);
  });

  it("still opens map links shared before the map moved", () => {
    open("/?lat=40.71&lng=-74.01&zoom=14&era=2018&terrain=1");
    expect(screen.getByTestId("where")).toHaveTextContent("/analyze?lat=40.71&lng=-74.01&zoom=14&era=2018&terrain=1");
  });
});
