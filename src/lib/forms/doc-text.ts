import type { Doc, DocBlock, DocCell } from "./doc-model";

/** Plain-text documents (the .txt download, packets, Documents) laid out like the printed form: 78 columns. */
const W = 78;
const GAP = 2;
const RULE = "=".repeat(W);
const LINE = "-".repeat(W);
const WRITE = "_".repeat(W);

const center = (s: string) => {
  const t = s.trim();
  return " ".repeat(Math.max(0, Math.floor((W - t.length) / 2))) + t;
};

/** Wraps text to a width, keeping its own line breaks. Returns one string per printed line. */
function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(""); continue; }
    let line = "";
    for (let word of words) {
      while (word.length > width) { // a word longer than the line is broken across lines
        if (line) { out.push(line); line = ""; }
        out.push(word.slice(0, width));
        word = word.slice(width);
      }
      const next = line ? `${line} ${word}` : word;
      if (next.length > width) { out.push(line); line = word; } else line = next;
    }
    if (line) out.push(line);
  }
  return out;
}

/** Column widths for a row: each column takes its share of the page, in proportion to its weight. */
function widthsFor(weights: number[]): number[] {
  const unit = Math.floor((W - GAP * (weights.length - 1)) / weights.reduce((a, b) => a + b, 0));
  return weights.map((w) => w * unit);
}

/** Lays columns side by side. Each column is built at its own width, so lines and labels line up. */
function columns(weights: number[], build: (i: number, width: number) => string[]): string[] {
  const widths = widthsFor(weights);
  const cols = widths.map((w, i) => build(i, w));
  const rows = Math.max(...cols.map((c) => c.length));
  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    out.push(cols.map((c, i) => (c[r] ?? "").padEnd(widths[i]!)).join(" ".repeat(GAP)).trimEnd());
  }
  return out;
}

/** "Label: value", or "Label: ____" with a writing line when the answer is empty. */
function cellLines(c: DocCell, width: number): string[] {
  return wrap(cellText(c, width), width);
}

/** The single-line form of a cell, used to decide whether it fits its column. */
function cellText(c: DocCell, width = W): string {
  const value = (c.value ?? "").trim();
  const shown = value || "_".repeat(Math.max(8, Math.min(24, width - c.label.length - 2)));
  return `${c.label}: ${shown}`;
}

const blankLines = (count: number) => Array.from({ length: count }, () => WRITE);

function renderCells(cells: DocCell[], sign: boolean): string[] {
  if (sign) {
    // Each signer and date sits over a line to sign on, the full width of its column.
    const weights = cells.map((c) => c.weight ?? 1);
    return columns(weights, (i, width) => [cells[i]!.label, "", "_".repeat(Math.max(4, width - 2))]);
  }
  // Cells share a row while every "Label: value" fits its column on one line. When one does not, the row's
  // cells stack at full width instead, so no label or value is broken across lines in a narrow column.
  const out: string[] = [];
  let row: DocCell[] = [];
  const flush = () => {
    if (!row.length) return;
    const weights = row.map((c) => c.weight ?? 1);
    const widths = widthsFor(weights);
    const fits = row.every((c, i) => cellText(c, widths[i]).length <= widths[i]!);
    if (row.length === 1 || fits) out.push(...columns(weights, (i, width) => cellLines(row[i]!, width)));
    else for (const c of row) out.push(...cellLines(c, W));
    row = [];
  };
  for (const c of cells) {
    const used = row.reduce((n, x) => n + (x.weight ?? 1), 0) + (c.weight ?? 1);
    if (row.length && used > 3) flush();
    row.push(c);
  }
  flush();
  return out;
}

function renderBlock(b: DocBlock, num: () => number): string[] {
  switch (b.t) {
    case "heading": return [`${num()}. ${b.text.toUpperCase()}`, LINE];
    case "box": return b.text.trim() ? wrap(b.text, W) : blankLines(Math.max(3, Math.round((b.min ?? 60) / 18)));
    case "para": return wrap(b.text, W);
    case "terms": return wrap(b.text, W - 4).map((l) => `  ${l}`);
    case "checks": return b.items.flatMap((i) => {
      const [first = "", ...rest] = wrap(i.label, W - 4);
      return [`[${i.checked ? "X" : " "}] ${first}`, ...rest.map((l) => `    ${l}`)];
    });
    case "rows": return b.rows.flatMap(([k, v]) => {
      const label = k.trim().padEnd(30, " ");
      const [first = "", ...rest] = wrap(v.trim() || "_".repeat(24), W - 30);
      return [`${label}${first}`, ...rest.map((l) => " ".repeat(30) + l)];
    });
    case "cells": return renderCells(b.cells, !!b.sign);
  }
}

/** The document as plain text, in the same order and sections as the printed page. */
export function docToText(doc: Doc): string {
  const out: string[] = [];
  const b = doc.business;
  if (b && (b.name || b.address || b.phone || b.email || b.license)) {
    if (b.name) out.push(center(b.name.toUpperCase()));
    if (b.address) out.push(center(b.address));
    const contact = [b.phone, b.email].filter(Boolean).join("   |   ");
    if (contact) out.push(center(contact));
    if (b.license) out.push(center(`LIC. #${b.license}`));
    out.push(RULE);
  }
  out.push("", center(doc.title.toUpperCase()));
  if (doc.subtitle) out.push(...wrap(doc.subtitle, W - 8).map(center));
  if (doc.submitted) out.push(center(doc.submitted));
  out.push(RULE);

  let n = 0;
  const num = () => ++n;
  for (const block of doc.blocks) {
    // The signature block gets a numbered heading of its own, like the printed form.
    if (block.t === "cells" && block.sign) out.push("", `${num()}. SIGNATURES`, LINE);
    out.push("", ...renderBlock(block, num));
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
}
