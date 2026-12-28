import { readFileSync } from "node:fs";
import { fireEvent, render, screen, within } from "@testing-library/react";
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
  it("keeps the editorial introduction tied to the real screening workflow", async () => {
    open();
    expect(await screen.findByRole("heading", { name: "How much rain could your lot hold?" })).toBeVisible();
    const intro = screen.getByRole("region", { name: "The next possibility is beneath our feet." });
    expect(intro).toHaveTextContent("same modeled storm");
    expect(within(intro).getByRole("link", { name: "Start with your lot" })).toHaveAttribute("href", "/brief");
    expect(await screen.findByRole("heading", { name: "Outline the pavement" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Put a storm on it" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Change one thing" })).toBeVisible();
    expect(screen.getByText("With thanks to William Zhu and the OpenCities contributors.")).toBeVisible();
    expect(screen.getByRole("navigation", { name: "The research behind it" })).toBeVisible();
  });

  it("sends an address to the outline step", async () => {
    open();
    fireEvent.change(await screen.findByLabelText(/Address or place/), { target: { value: " 12 Main St, Kingston NY " } });
    fireEvent.click(screen.getByRole("button", { name: "Find the lot" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/brief?find=12+Main+St%2C+Kingston+NY");
  });

  it("opens the drainage example without carrying the address being typed", async () => {
    open();
    fireEvent.change(await screen.findByLabelText(/Address or place/), { target: { value: "Private address" } });
    fireEvent.click(screen.getByRole("link", { name: "Try a drainage study" }));
    expect(screen.getByTestId("where").textContent).toBe("/drainage");
  });

  it("opens the worked Queens brief beside search without submitting the typed address", async () => {
    open();
    const search = within(await screen.findByRole("search"));
    fireEvent.change(search.getByRole("textbox"), { target: { value: "123 Private Street" } });
    const example = search.getByRole("link", { name: "Try a real example" });
    expect(example).toHaveAttribute("href", "/demos/parking-lot/brief");
    fireEvent.click(example);
    expect(screen.getByTestId("where").textContent).toBe("/demos/parking-lot/brief");
  });

  it("offers both city studies without loading a viewer, even if the Queens data fails", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 503 }));
    open();
    const cities = within(await screen.findByRole("navigation", { name: "City studies" }));
    expect(cities.getByRole("link", { name: "New York City" })).toHaveAttribute("href", "/open-cities/index.html");
    expect(cities.getByRole("link", { name: "Washington, DC" })).toHaveAttribute("href", "/city");
    expect(document.querySelector("iframe")).toBeNull();
    expect(screen.getByRole("button", { name: "Find the lot" })).toBeEnabled();
    fireEvent.click(cities.getByRole("link", { name: "Washington, DC" }));
    expect(screen.getByTestId("where").textContent).toBe("/city");
  });

  it("keeps the survey art decorative and provides a direct path to the lot", async () => {
    open();
    const jump = await screen.findByRole("link", { name: "See the Queens lot" });
    expect(jump).toHaveAttribute("href", "#story-outline");
    expect(document.getElementById("story-outline")).toHaveTextContent("Outline the pavement");
    expect(document.querySelector(".story-survey")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("button", { name: "Find the lot" })).toBeEnabled();
  });

  it("features an optional film without mounting a video or replacing the educational story", async () => {
    open();
    const film = await screen.findByRole("link", { name: "Watch the film" });
    expect(film).toHaveAttribute("href", "/film/index.html");
    expect(document.querySelector("video, iframe, source[type='video/mp4']")).toBeNull();
    expect(screen.getByRole("link", { name: "See the Queens lot" })).toHaveAttribute("href", "#story-outline");
    expect(screen.getByRole("link", { name: "Try a real example" })).toHaveAttribute("href", "/demos/parking-lot/brief");
    const staticPage = new DOMParser().parseFromString(readFileSync("public/film/index.html", "utf8"), "text/html");
    const player = staticPage.querySelector("video");
    expect(player?.hasAttribute("controls")).toBe(true);
    expect(player?.hasAttribute("autoplay")).toBe(false);
    expect(player?.getAttribute("preload")).toBe("none");
    expect(staticPage.body.textContent).toContain("William Zhu");
    expect(staticPage.body.textContent).toContain("Visual description");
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
