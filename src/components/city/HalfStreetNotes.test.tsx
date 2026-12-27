import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { halfStreetLot } from "@/lib/city/halfStreet";
import { HalfStreetNotes } from "./HalfStreetNotes";

const record = {
  format: "mannahatta-half-street-notes/v1",
  site: "osm-way:48110941",
  outline: halfStreetLot.site.contentHash,
  date: "2024-02-29",
  access: "Synthetic plan A",
  drainage: "Sketch B\n  Check outlet",
  ground: "<a>Report C</a>",
  review: "Question D",
};
const file = (data: unknown) => new File([JSON.stringify(data)], "visit.json", { type: "application/json" });
const access = () => screen.getByLabelText("Access and boundary");
const enter = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });

async function restore(input: File) {
  const picker = screen.getByLabelText("Restore notes from a file");
  fireEvent.change(picker, { target: { files: [input] } });
  await waitFor(() => expect(picker).toBeEnabled());
}

afterEach(() => vi.restoreAllMocks());

describe("Half Street site visit", () => {
  it("restores and downloads only the bound worksheet, preserving multiline text in print", async () => {
    const originalUrl = window.location.href;
    const write = vi.spyOn(Storage.prototype, "setItem");
    const fetch = vi.spyOn(window, "fetch");
    const create = vi.spyOn(URL, "createObjectURL");
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const confirm = vi.spyOn(window, "confirm");
    const { container, unmount } = render(<HalfStreetNotes />);
    expect(screen.getAllByRole("textbox")).toHaveLength(4);
    await restore(file(record));
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Visit date")).toHaveValue(record.date);
    expect(access()).toHaveValue(record.access);
    expect(screen.getByLabelText("Low points and drainage")).toHaveValue(record.drainage);
    expect(screen.getByLabelText("Ground conditions")).toHaveValue(record.ground);
    expect(screen.getByLabelText("Agency and flood review")).toHaveValue(record.review);
    expect(container.querySelector("a")).toBeNull();
    expect(Array.from(container.querySelectorAll(".hs-print"), (el) => el.textContent))
      .toEqual([record.date, record.access, record.drainage, record.ground, record.review]);
    expect(create).not.toHaveBeenCalled();
    enter(access(), "Revised synthetic reference");
    fireEvent.click(screen.getByRole("button", { name: /Download notes/ }));
    expect(click).toHaveBeenCalledOnce();
    const blob = create.mock.calls[0][0] as Blob;
    expect(blob.type).toBe("application/json");
    unmount();
    render(<HalfStreetNotes />);
    expect(access()).toHaveValue("");
    await restore(new File([blob], "copy.json", { type: blob.type }));
    expect(access()).toHaveValue("Revised synthetic reference");
    expect(screen.getByLabelText("Low points and drainage")).toHaveValue(record.drainage);
    expect(window.location.href).toBe(originalUrl);
    expect(fetch).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it("asks before replacing any entries, including a date alone, and preserves them on cancel", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<HalfStreetNotes />);
    enter(screen.getByLabelText("Visit date"), "2025-01-15");
    await restore(file(record));
    expect(screen.getByLabelText("Visit date")).toHaveValue("2025-01-15");
    expect(access()).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent("canceled");
    await restore(file(record));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(access()).toHaveValue(record.access);
  });

  it("rejects malformed, oversized and unrelated records before prompting or changing anything", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<HalfStreetNotes />);
    await restore(file(record));
    const before = Array.from(document.querySelectorAll(".hs-print"), (el) => el.textContent);
    for (const bad of [
      new File(["{"], "broken.json"),
      new File([new Uint8Array([255])], "invalid.json"),
      new File([JSON.stringify(record)], "bad.json", { type: "text/html" }),
      new File([JSON.stringify(record)], "bad.txt"),
      new File([" ".repeat(16385), JSON.stringify(record)], "large.json"),
      file({ ...record, site: "osm-way:48102054" }),
      file({ ...record, outline: "different" }),
      file({ ...record, date: "2025-02-29" }),
      file({ ...record, format: "other" }),
      file({ ...record, review: undefined }),
      file({ ...record, ground: false }),
      file({ ...record, access: "x".repeat(401) }),
      file({ ...record, drainage: "a\u202eb" }),
      file({ ...record, approved: true }),
    ]) {
      await restore(bad);
      expect(screen.getByRole("status")).toHaveTextContent("unchanged");
      expect(Array.from(document.querySelectorAll(".hs-print"), (el) => el.textContent)).toEqual(before);
    }
    expect(confirm).not.toHaveBeenCalled();
  });

  it("leaves the draft editable when file reading or download fails", async () => {
    render(<HalfStreetNotes />);
    enter(access(), "Draft reference");
    vi.spyOn(FileReader.prototype, "readAsArrayBuffer").mockImplementation(() => { throw new Error("Unavailable"); });
    await restore(file(record));
    expect(access()).toHaveValue("Draft reference");
    expect(access()).toBeEnabled();
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => { throw new Error("Blocked"); });
    fireEvent.click(screen.getByRole("button", { name: /Download notes/ }));
    expect(screen.getByRole("status")).toHaveTextContent("Could not download");
    expect(access()).toHaveValue("Draft reference");
  });
});
