import { existsSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "./SiteFooter";

describe("SiteFooter feedback link", () => {
  const link = () => {
    // A brief's address holds the lot's outline and name.
    render(<MemoryRouter initialEntries={["/brief?outline=j43ktEskn&name=Client+lot"]}><SiteFooter /></MemoryRouter>);
    return screen.getByRole("link", { name: "Send feedback" });
  };

  it("says it is public before anyone follows it", () => {
    expect(link()).toHaveAccessibleDescription(/public GitHub issue/);
  });

  it("carries nothing about the lot on the page", () => {
    expect(link()).toHaveAttribute("href", "https://github.com/topherchris420/cognisync-terrain-weaver/issues/new?template=feedback.md");
  });

  it("points at a form that exists", () => {
    const template = new URL(link().getAttribute("href")!).searchParams.get("template");
    expect(existsSync(`.github/ISSUE_TEMPLATE/${template}`)).toBe(true);
  });
});
