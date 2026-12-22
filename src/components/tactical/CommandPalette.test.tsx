import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CommandPalette } from "./CommandPalette";
import { SensorOpticsProvider, useSensorOptics } from "@/lib/sensor-optics-context";

function Open(props: Parameters<typeof CommandPalette>[0]) {
  const { setCommandPaletteOpen, mode } = useSensorOptics();
  useEffect(() => setCommandPaletteOpen(true), [setCommandPaletteOpen]);
  return <><output>{mode}</output><CommandPalette {...props} /></>;
}

const show = (props: Parameters<typeof CommandPalette>[0] = {}) => render(<SensorOpticsProvider><Open {...props} /></SensorOpticsProvider>);
const type = (value: string, enter = true) => {
  const box = screen.getByRole("textbox", { name: "Command" });
  fireEvent.change(box, { target: { value } });
  if (enter) fireEvent.keyDown(box, { key: "Enter" });
};

describe("CommandPalette", () => {
  it("lists the map displays, and says none of them is another sensor", () => {
    show();
    expect(screen.getByRole("dialog", { name: "Commands" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Black and white/ })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/thermal|infrared|night vision/i);
  });

  it("filters as you type", () => {
    show();
    type("green", false);
    expect(screen.getByRole("button", { name: /Green tint/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Black and white/ })).not.toBeInTheDocument();
  });

  it.each(["Copenhagen", "fly to Copenhagen", "Go to copenhagen, DK"])("“%s” goes to Copenhagen", (text) => {
    const go = vi.fn();
    show({ onSelectCity: go });
    type(text);
    expect(go).toHaveBeenCalledWith(expect.objectContaining({ label: "Copenhagen, DK" }));
  });

  it.each([["Switch to NVG", "NVG"], ["black and white", "NOIR"], ["thermal", "FLIR"], ["standard", "NORMAL"]])("“%s” still changes the display", (text, mode) => {
    show();
    type(text);
    expect(document.querySelector("output")).toHaveTextContent(mode);
  });

  it.each(["Run 50 mm storm", "run the storm", "simulation"])("“%s” runs the storm", (text) => {
    const storm = vi.fn();
    show({ onRunSimulation: storm });
    type(text);
    expect(storm).toHaveBeenCalledOnce();
  });

  it("offers no storm or report before a place has been scanned", () => {
    show();
    expect(screen.queryByRole("button", { name: /storm|PDF/i })).not.toBeInTheDocument();
  });

  it("stays open and says so when nothing matches", () => {
    show();
    type("Atlantis");
    expect(screen.getByRole("status")).toHaveTextContent("Nothing matches “Atlantis”.");
  });
});
