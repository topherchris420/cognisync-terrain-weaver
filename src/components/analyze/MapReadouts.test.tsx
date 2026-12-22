import { describe, expect, it } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MapReadouts } from "./MapReadouts";
import { SensorOpticsProvider } from "@/lib/sensor-optics-context";
import { RISK_BANDS, classifyFloodRisk, riskLabel } from "@/lib/absorption";

const show = (props: Partial<Parameters<typeof MapReadouts>[0]> = {}) => {
  render(<SensorOpticsProvider><MapReadouts lat={40.758} lng={-73.985} zoom={15} {...props} /></SensorOpticsProvider>);
  fireEvent.keyDown(window, { key: "h" });
};

describe("MapReadouts", () => {
  it("stays closed until asked for", () => {
    render(<SensorOpticsProvider><MapReadouts lat={40.758} lng={-73.985} zoom={15} /></SensorOpticsProvider>);
    expect(screen.queryByRole("region", { name: "Map readouts" })).not.toBeInTheDocument();
  });

  it("does not invent a score, a band or an area before a scan", () => {
    show();
    expect(screen.getByText("Not scanned")).toBeInTheDocument();
    expect(screen.queryByText(/of 100/)).not.toBeInTheDocument();
    expect(screen.queryByText("Runoff")).not.toBeInTheDocument();
    expect(screen.queryByText(/km²/)).not.toBeInTheDocument();
  });

  it("lists the map's coordinates, grid square and area", () => {
    show({ areaKm2: 1.42, score: 64.2 });
    for (const text of ["40.75800°", "-73.98500°", "FN30as", "1.42 km²", "64.2 of 100"]) expect(screen.getByText(text)).toBeInTheDocument();
  });

  it.each([RISK_BANDS.moderate - 1, RISK_BANDS.moderate, RISK_BANDS.low - 1, RISK_BANDS.low])("grades %s in the same band as the rest of the app", (score) => {
    show({ score });
    expect(screen.getByText(riskLabel(classifyFloodRisk(score)))).toBeInTheDocument();
  });
});
