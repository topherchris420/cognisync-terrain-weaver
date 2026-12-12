import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ParkingFieldBrief } from "./ParkingFieldBrief";

const storm = { label: "The first inch", mm: 25.4, detail: "illustrative storm" };

describe("printable Flushing field brief", () => {
  it("separates official counts from map data and avoids a layout claim", () => {
    render(<ParkingFieldBrief areaM2={2652} storm={storm} mappedCapacity={87} />);
    const brief = screen.getByRole("article", { name: "Flushing #2 field brief" });
    expect(within(brief).getByText(/lists 87 spaces.*counts disagree/)).toBeInTheDocument();
    expect(within(brief).getByText("82 spaces")).toBeInTheDocument();
    expect(within(brief).getByText(/including 4 accessible and 8 fast-charging/)).toBeInTheDocument();
    expect(within(brief).getByText("Layout feasibility unverified.")).toBeInTheDocument();
    expect(within(brief).getByRole("table", { name: /modeled runoff remaining/i })).toBeInTheDocument();
    expect(within(brief).getAllByRole("listitem")).toHaveLength(4);
  });

  it("updates the comparison with the selected storm and prints the brief", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    try {
      const { rerender } = render(<ParkingFieldBrief areaM2={2652} storm={storm} mappedCapacity={NaN} />);
      expect(screen.getByText(/does not provide a usable capacity/)).toBeInTheDocument();
      const before = screen.getByRole("table").textContent;
      rerender(<ParkingFieldBrief areaM2={2652} storm={{ ...storm, label: "A heavy day", mm: 80 }} mappedCapacity={82} />);
      expect(screen.getByText("A heavy day, 80 mm.")).toBeInTheDocument();
      expect(screen.getByRole("table").textContent).not.toBe(before);
      expect(screen.queryByText(/counts disagree/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Print or save brief as PDF" }));
      expect(print).toHaveBeenCalledOnce();
    } finally {
      print.mockRestore();
    }
  });
});
