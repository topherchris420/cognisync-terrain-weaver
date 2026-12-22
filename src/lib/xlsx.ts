/**
 * A one-sheet Excel workbook with formulas, written by hand: a stored ZIP of
 * six small XML files. It exists so the brief's calculation can leave the app
 * as a live spreadsheet without adding a dependency.
 */

const STYLES = ["plain", "bold", "title", "head", "whole", "fine", "cents", "percent", "plainInput", "wholeInput", "fineInput", "centsInput", "percentInput"] as const;
export type CellStyle = (typeof STYLES)[number];
/** `f` is a formula without its "="; `v` is then the value shown before Excel recalculates. */
export interface Cell {
  v: string | number;
  f?: string;
  style?: CellStyle;
}
export type Row = Cell[];

const escape = (s: string) =>
  s
    // Control characters are not allowed in XML at all.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";

/** Fonts: 0 plain, 1 bold, 2 title, 3 input. Format 164 is custom; the rest are built in. */
const FORMATS: Record<CellStyle, [font: number, format: number]> = {
  plain: [0, 0],
  bold: [1, 0],
  title: [2, 0],
  head: [1, 0],
  whole: [0, 3],
  fine: [0, 164],
  cents: [0, 4],
  percent: [0, 9],
  plainInput: [3, 0],
  wholeInput: [3, 3],
  fineInput: [3, 164],
  centsInput: [3, 4],
  percentInput: [3, 9],
};

const styles = () =>
  `${XML}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.000"/></numFmts>` +
  '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="15"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF0000FF"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  "<borders count=\"2\"><border/><border><left/><right/><top/><bottom style=\"thin\"><color auto=\"1\"/></bottom><diagonal/></border></borders>" +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  `<cellXfs count="${STYLES.length}">${STYLES.map((s) => `<xf numFmtId="${FORMATS[s][1]}" fontId="${FORMATS[s][0]}" fillId="0" borderId="${s === "head" ? 1 : 0}" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>`).join("")}</cellXfs></styleSheet>`;

const column = (i: number) => String.fromCharCode(65 + i);

function sheet(rows: Row[], widths: number[]): string {
  const cells = rows
    .map((row, r) => {
      const inner = row
        .map((c, i) => {
          const at = `r="${column(i)}${r + 1}" s="${STYLES.indexOf(c.style ?? "plain")}"`;
          if (typeof c.v === "string") return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${escape(c.v)}</t></is></c>`;
          if (!Number.isFinite(c.v)) throw new RangeError("A workbook cell needs a finite number.");
          return `<c ${at}>${c.f ? `<f>${escape(c.f)}</f>` : ""}<v>${c.v}</v></c>`;
        })
        .join("");
      return `<row r="${r + 1}">${inner}</row>`;
    })
    .join("");
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  return `${XML}<worksheet xmlns="${MAIN}"><cols>${cols}</cols><sheetData>${cells}</sheetData><pageSetup orientation="landscape" fitToHeight="1"/></worksheet>`;
}

function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (const b of bytes) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return ~crc >>> 0;
}

/** Files stored without compression: the workbook is a few kilobytes. */
function zip(files: Array<[name: string, text: string]>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  const record = (size: number, write: (v: DataView) => void) => {
    const bytes = new Uint8Array(size);
    write(new DataView(bytes.buffer));
    return bytes;
  };
  for (const [name, text] of files) {
    const [path, data] = [encoder.encode(name), encoder.encode(text)];
    const common = (v: DataView, at: number) => {
      v.setUint16(at, 20, true);
      v.setUint16(at + 2, 0x0800, true); // names are UTF-8
      v.setUint16(at + 8, 0x21, true); // 1 January 1980: the format needs a date, and this one says nothing
      v.setUint32(at + 10, crc32(data), true);
      v.setUint32(at + 14, data.length, true);
      v.setUint32(at + 18, data.length, true);
      v.setUint16(at + 22, path.length, true);
    };
    const local = record(30, (v) => {
      v.setUint32(0, 0x04034b50, true);
      common(v, 4);
    });
    directory.push(
      record(46, (v) => {
        v.setUint32(0, 0x02014b50, true);
        v.setUint16(4, 20, true);
        common(v, 6);
        v.setUint32(42, offset, true);
      }),
      path
    );
    parts.push(local, path, data);
    offset += 30 + path.length + data.length;
  }
  const size = directory.reduce((s, d) => s + d.length, 0);
  const end = record(22, (v) => {
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, files.length, true);
    v.setUint16(10, files.length, true);
    v.setUint32(12, size, true);
    v.setUint32(16, offset, true);
  });
  const out = new Uint8Array(offset + size + 22);
  let at = 0;
  for (const part of [...parts, ...directory, end]) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function workbook(name: string, rows: Row[], widths: number[]): Uint8Array<ArrayBuffer> {
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  return zip([
    [
      "[Content_Types].xml",
      `${XML}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`,
    ],
    ["_rels/.rels", `${XML}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    // fullCalcOnLoad: Excel works every formula itself instead of trusting the values stored beside them.
    ["xl/workbook.xml", `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="${escape(name)}" sheetId="1" r:id="rId1"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${XML}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/worksheets/sheet1.xml", sheet(rows, widths)],
    ["xl/styles.xml", styles()],
  ]);
}
