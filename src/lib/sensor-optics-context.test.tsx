import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SensorOpticsProvider } from "./sensor-optics-context";
import app from "../App.tsx?raw";

describe("map display modes", () => {
  it("hand the filter to the map and never recolor the page", () => {
    render(<SensorOpticsProvider><p>Page</p></SensorOpticsProvider>);
    const wrapper = screen.getByText("Page").parentElement!;
    fireEvent.keyDown(window, { key: "5" });
    expect(wrapper.style.getPropertyValue("--map-filter")).toMatch(/grayscale/);
    expect(wrapper.style.filter).toBe("");
  });

  it("are mounted for the Map studio alone, so their keys do nothing on other pages", () => {
    expect(app.match(/<SensorOpticsProvider>/g)).toHaveLength(1);
    expect(app).toContain('path="/analyze" element={<SensorOpticsProvider><Analyze /></SensorOpticsProvider>}');
  });
});
