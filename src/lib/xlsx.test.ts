import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { workbook } from "./xlsx";

/** Reads a stored ZIP back from its central directory. */
function unzip(bytes: Uint8Array): Record<string, string> {
  const v = new DataView(bytes.buffer);
  const end = bytes.length - 22;
  expect(v.getUint32(end, true)).toBe(0x06054b50);
  const files: Record<string, string> = {};
  let at = v.getUint32(end + 16, true);
  for (let i = 0; i < v.getUint16(end + 10, true); i++) {
    expect(v.getUint32(at, true)).toBe(0x02014b50);
    const [crc, size, path, local] = [v.getUint32(at + 16, true), v.getUint32(at + 24, true), v.getUint16(at + 28, true), v.getUint32(at + 42, true)];
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + path));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    expect(crc32(data)).toBe(crc);
    files[name] = new TextDecoder().decode(data);
    at += 46 + path;
  }
  return files;
}

describe("workbook", () => {
  const files = unzip(workbook("Calc", [[{ v: "=1+1 & <b>\u0007" }, { v: 2.5, style: "wholeInput" }, { v: 5, f: "B1*2" }]], [20, 10, 10]));
  const doc = new DOMParser().parseFromString(files["xl/worksheets/sheet1.xml"], "application/xml");
  it("holds every part a spreadsheet program looks for, all well formed", () => {
    expect(Object.keys(files).sort()).toEqual(["[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml"]);
    for (const [name, xml] of Object.entries(files)) expect(new DOMParser().parseFromString(xml, "application/xml").querySelector("parsererror"), name).toBeNull();
  });
  it("writes typed text as text, even when it looks like a formula", () => {
    const [cell] = doc.querySelectorAll("c");
    expect(cell.getAttribute("t")).toBe("inlineStr");
    expect(cell.querySelector("f")).toBeNull();
    expect(cell.textContent).toBe("=1+1 & <b>");
  });
  it("writes formulas with the value to show first", () => {
    const cell = doc.querySelector('c[r="C1"]')!;
    expect([cell.querySelector("f")!.textContent, cell.querySelector("v")!.textContent]).toEqual(["B1*2", "5"]);
  });
  it("refuses a number that is not one", () => {
    expect(() => workbook("Calc", [[{ v: Number.NaN }]], [10])).toThrow(RangeError);
  });
});
