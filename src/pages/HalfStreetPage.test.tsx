import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import HalfStreetPage from "./HalfStreetPage";

vi.mock("@/components/AppNav", () => ({ AppNav: () => null }));

function open(depth?: number) {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/city/half-street", state: { depth } }]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <HalfStreetPage />
    </MemoryRouter>
  );
}

describe("Half Street field study", () => {
  it("separates the mapped flood zone, sketch and private observations from the volume screen", () => {
    open();
    expect(screen.getByText(/19.4% of the parking outline/)).toBeVisible();
    expect(screen.getByText("ODbL 1.0")).toHaveAttribute("href", "https://opendatacommons.org/licenses/odbl/1-0/");
    expect(screen.getByText("6,869 ft³")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Proposed layout" }));
    fireEvent.change(screen.getByLabelText("Ground conditions"), { target: { value: "Synthetic test" } });
    expect(screen.getByRole("img", { name: /Concept only/ })).toBeVisible();
    expect(screen.getByText("6,869 ft³")).toBeVisible();
    fireEvent.change(screen.getByRole("slider"), { target: { value: "50" } });
    expect(screen.getByText("11,434 ft³")).toBeVisible();
    fireEvent.change(screen.getByRole("slider"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /shallower/ }));
    expect(screen.getByText("9,716 ft³")).toBeVisible();
    expect(screen.getByLabelText("Ground conditions")).toHaveValue("Synthetic test");
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("accepts a tour storm but still flags a zero-overflow result", () => {
    open(1);
    expect(screen.getByRole("button", { name: "1" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/could still cause ponding/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "8.3" }));
    expect(screen.getByText("24,726 ft³")).toBeVisible();
  });
});
