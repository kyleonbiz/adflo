import { describe, expect, it } from "vitest";
import { xlsxToCsv } from "@/lib/datasets/xlsx-read";
import { csvRows, csvToXlsx } from "@/lib/export/csv-to-xlsx";
import { toCsv } from "@/lib/csv";

describe("csvToXlsx", () => {
  it("reads quoted commas, quotes and line breaks", () => {
    expect(csvRows(toCsv([["a", "b"], ['x, "y"', "line1\nline2"]]))).toEqual([["a", "b"], ['x, "y"', "line1\nline2"]]);
  });

  it("round-trips through the workbook reader, keeping leading zeros and accents", () => {
    const csv = toCsv([["Name", "Code"], ["Café", "00123"]]);
    expect(csvRows(xlsxToCsv(csvToXlsx(csv)))).toEqual([["Name", "Code"], ["Café", "00123"]]);
  });

  it("drops the formula guard apostrophe, since workbook cells are text", () => {
    const csv = toCsv([["Note"], ["=SUM(A1)"]]);
    expect(csv).toContain("'=SUM(A1)");
    expect(csvRows(xlsxToCsv(csvToXlsx(csv)))[1]).toEqual(["=SUM(A1)"]);
  });
});
