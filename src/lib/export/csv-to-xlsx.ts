import { datasetToXlsx } from "@/lib/datasets/xlsx";

/** Reads CSV text (as written by toCsv) into rows of cells. No size limits: this only ever reads our own exports. */
export function csvRows(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
      else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ""));
}

/** An .xlsx workbook from the same CSV text an export already builds, so both formats always match. Cells stay text, so IDs keep their leading zeros. */
export function csvToXlsx(csv: string, sheet = "Export"): Uint8Array {
  const [head = [], ...body] = csvRows(csv);
  // toCsv prefixes risky cells with ' so a CSV never runs as a formula; a spreadsheet cell stored as text needs no such guard.
  const clean = (c: string) => (c === "" ? null : c.replace(/^'(?=[=+\-@\t\r])/, ""));
  return datasetToXlsx({
    name: sheet,
    columns: head.map((h) => ({ name: h, type: "text" as const, required: false })),
    rows: body.map((r) => head.map((_, i) => clean(r[i] ?? ""))),
  });
}
