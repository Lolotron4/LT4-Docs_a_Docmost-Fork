import { describe, expect, it } from "vitest";
import { normalizePrintConfig } from "@docmost/editor-ext";
import { buildPrintCss, fillPlaceholders, toCssContent, type PrintContext } from "./print-document";
import { formatFromSize, guessPdfFormat } from "./pdf-format";

const ctx: PrintContext = {
  title: 'Test "A" \\ {page}',
  space: "Schule",
  author: "Mario",
  user: "Anna",
  updated: "1.1.",
  date: "2.1.",
  labels: { name: "Name", class: "Klasse", date: "Datum" },
};

describe("Kopf- und Fußzeile", () => {
  it("schützt Anführungszeichen und ersetzt nur einmal", () => {
    expect(toCssContent("{title} – {page}/{pages}", ctx)).toBe(
      '"Test \\"A\\" \\\\ {page}" " – " counter(page) "/" counter(pages)',
    );
    expect(toCssContent("", ctx)).toBe("none");
    expect(fillPlaceholders("{title} {page}/{pages} {x}", ctx, 2, 5)).toBe(
      'Test "A" \\ {page} 2/5 {x}',
    );
  });
});

describe("Druck-CSS", () => {
  it("setzt Papiergröße, Ränder und Farben", () => {
    const css = buildPrintCss(
      normalizePrintConfig({ format: "A5", orientation: "landscape", scheme: "dark" }),
      ctx,
    );
    expect(css).toContain("size: 210mm 148mm");
    expect(css).toContain("margin: 20mm 18mm 20mm 18mm");
    expect(css).toContain("background: #1a1b1e");
  });
});

describe("PDF-Format", () => {
  it("erkennt A-Formate und eigene Größen", () => {
    expect(formatFromSize(420, 297)).toEqual({ format: "A3", orientation: "landscape" });
    expect(formatFromSize(100, 200)).toMatchObject({ format: "custom", width: 100, height: 200 });
    expect(guessPdfFormat(new TextEncoder().encode("/MediaBox [0 0 419.53 595.28]").buffer as ArrayBuffer)).toEqual({
      format: "A5",
      orientation: "portrait",
    });
    expect(guessPdfFormat(new TextEncoder().encode("nichts").buffer as ArrayBuffer)).toEqual({});
  });
});
